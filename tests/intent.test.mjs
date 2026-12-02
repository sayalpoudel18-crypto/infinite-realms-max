import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../api/lib/intent.js';

const T = (m) => classify(m).type;
const table = {
  HELP: ["I'm confused on what I should be doing", 'I’m confused on what I should be doing', 'im confused', 'Im so lost', "I don't understand what's going on", 'I have no idea what to do', 'help', 'how do I play', 'what am I supposed to be doing?', 'what is my goal', 'I feel stuck', 'where do I start', 'confused', 'I’M CONFUSED!!!', "i'm  confused   on   what to do"],
  ADVICE: ['What do you recommend I should do', 'what would you suggest?', 'any hints?', 'give me a hint', 'what should I do next', 'What do I do next then?', 'what now', 'what is the best next step', 'advice please', 'What do you recommend?'],
  STATS: ['Show me my stats', 'show my stats', 'stats', 'check my status', 'what are my stats?', 'how much hp do I have', 'how much qi do i have?', 'Can you tell me my hp?', 'display my character sheet', 'What is my HP'],
  QUESTION: ['Should I cultivate?', 'What happens if I cultivate', 'can I break through now?', 'is it safe to go to the ridge?', 'what is a spirit root', 'who is Examiner Gu?', 'how do I cultivate', 'what is my inventory', 'who is here', 'where am I', 'do I have enough qi?', 'I think Han did it', 'what if I attack the examiner', 'Is the pillar dangerous?', 'how can I regain qi'],
  UNCLEAR: ['H', 'asdf', '???', '...', 'x', "Don't attack the examiner", 'do not cultivate', 'Never mind', 'I won\'t cultivate', 'stop', 'the pillar glows', 'Do the thing', '🙂'],
  META: ['Story direction: What do I do next then?', 'GM: where is this going', 'story direction - give me hooks', '(OOC) how does the plot work'],
  ACTION: ['Try to find out what your roots are', 'Find out what your roots are', 'Cultivate', 'cultivate!', 'I cultivate', 'Please meditate', 'break through', 'inspect the pillar', 'go to the records hall', 'rest', 'I want to rest', 'attack the examiner', 'I juggle three stones', 'search the ledgers', 'wait'],
  DIALOGUE: ['Ask Examiner Gu about the pillar', 'talk to Lin Yue', 'say "hello"', 'tell Wen Ruo about the silver dust', 'greet the examiner'],
};
for (const [type, msgs] of Object.entries(table)) {
  test(`classifies ${type}`, () => {
    const bad = msgs.filter(m => T(m) !== type).map(m => `${JSON.stringify(m)} -> ${T(m)}`);
    assert.deepEqual(bad, []);
  });
}

test('questions about or negations of an action are never ACTION', () => {
  for (const verb of ['cultivate', 'attack the examiner', 'rest', 'break through', 'go to the ridge', 'search the ledgers']) {
    for (const wrap of [`Should I ${verb}?`, `Can I ${verb}?`, `what if I ${verb}`, `${verb}?`, `Don't ${verb}`, `I will not ${verb}`, `do not ${verb}`, `never ${verb}`, `how do I ${verb}`, `I wonder if I should ${verb}`]) {
      assert.notEqual(T(wrap), 'ACTION', wrap);
    }
  }
});

test('curly quotes, case, punctuation and whitespace do not change the intent', () => {
  const variants = ["I'm confused on what I should be doing", 'I’m confused on what I should be doing', "I`m confused on what I should be doing", 'i m confused on what i should be doing', "  I’M   CONFUSED on what I should be doing!!! ", 'Im confused on what I should be doing…'];
  for (const v of variants) assert.equal(T(v), 'HELP', v);
});

test('compound input resolves only the first request and defers the rest', () => {
  const r = classify('Cultivate and then show me my stats');
  assert.equal(r.type, 'ACTION'); assert.equal(r.deferred, 'show me my stats');
});

test('hostile / odd input never throws', () => {
  for (const v of ['', ' ', '\u0000', 'a'.repeat(5000), '(((((', '$&^%', '\n\n', '‮', '__proto__', 'constructor', '{"a":1}', '🙂'.repeat(100)]) {
    assert.ok(classify(v).type);
  }
});
