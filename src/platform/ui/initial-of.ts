/** First character of a name as people see it: `slice(0, 1)` cuts an emoji in half. */
export const initialOf = (name: string): string => Array.from(name.trim())[0] ?? '?';
