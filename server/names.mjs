/** A name of a city as the name of a file. */
export const fileSlug = n => String(n || '').normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'citta';
