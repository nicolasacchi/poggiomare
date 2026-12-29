// One line of text written by a person, as short as asked and without control characters. The same rule as cleanText of commands.js, kept apart so that the protocol can read the shapes without the whole game.
export const cleanLabel = (t, max = 40) => (typeof t === 'string' ? [...t.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : '');
