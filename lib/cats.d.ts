export type Cat = 'food' | 'groceries' | 'transport' | 'shopping' | 'bills' | 'home' | 'health' | 'fun' | 'travel' | 'education' | 'other';
export const CATS: Cat[];
export function guessCat(what: string): Cat;
