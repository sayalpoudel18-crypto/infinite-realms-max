// Experimental Worker/D1 adapter; not used by either hosted Vercel alias.
export function d1Store(db) {
  return {
    async read(id, request='load') {
      const row=await db.prepare(`SELECT c.record, c.revision, r.receipt FROM campaigns c
        LEFT JOIN receipts r ON r.id = c.id AND r.request = ? WHERE c.id = ?`).bind(request,id).first();
      return row?.revision===-1 ? {deleted:true} : row ?? {};
    },
    async commit(id,revision,request,record,receipt) {
      const write = revision===-1
        ? db.prepare('INSERT OR IGNORE INTO campaigns VALUES (?, 0, ?, ?)').bind(id,record,request)
        : db.prepare(`UPDATE campaigns SET revision=revision+1, record=?, last_request=?
            WHERE id=? AND revision=? AND NOT EXISTS (SELECT 1 FROM receipts WHERE id=? AND request=?)`)
            .bind(record,request,id,revision,id,request);
      // D1 batch is atomic: either both the winning revision and receipt persist, or neither.
      const addReceipt=db.prepare(`INSERT OR IGNORE INTO receipts (id,request,receipt)
        SELECT ?, ?, ? FROM campaigns WHERE id=? AND revision=? AND last_request=?`)
        .bind(id,request,receipt,id,revision+1,request);
      const [result]=await db.batch([write,addReceipt]);
      return result.meta.changes===1;
    },
    async erase(id,revision) {
      const tombstone=db.prepare("UPDATE campaigns SET revision=-1, record='', last_request='' WHERE id=? AND revision=?")
        .bind(id,revision);
      const remove=db.prepare('DELETE FROM receipts WHERE id=? AND EXISTS (SELECT 1 FROM campaigns WHERE id=? AND revision=-1)')
        .bind(id,id);
      const current=db.prepare('SELECT revision FROM campaigns WHERE id=?').bind(id);
      const [, , result]=await db.batch([tombstone,remove,current]);
      return !result.results.length ? -1 : result.results[0].revision===-1 ? 1 : 0;
    },
  };
}
