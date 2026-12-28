// The same spelling rules apply to the reference file and addresses entered by users.
export const cityKey = name => (name || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/\bste\b/g, 'sainte').replace(/\bst\b/g, 'saint').replace(/[^a-z0-9]/g, '');
