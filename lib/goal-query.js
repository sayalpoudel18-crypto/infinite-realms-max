// Read-only player goals, not questions directed at a character or action plans.
export function isGoalQuestion(intent) {
  return intent.type === 'question' && !intent.plan && !intent.incompleteQuote &&
    /^(?:what(?:'s| is| are) (?:my|our|the) (?:current |main |next )?(?:goals?|objectives?|mission|quest)|what am i trying to (?:do|achieve)|what do i need to (?:do|achieve))[.!? ]*$/.test(intent.text);
}
