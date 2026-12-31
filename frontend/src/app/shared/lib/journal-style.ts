/**
 * Journal-ledger styling (RD-4.10/RD-5.3): one shared mapping from a
 * transaction type to its status-pill class and signed money class — used by
 * the custody movements ledgers and the custody detail journal.
 */
export function journalStampClass(type: string): string {
  if (type.includes('return')) {
    return 'stamp--success';
  }
  if (type.includes('transfer_in') || type === 'custody_out') {
    return 'stamp--info';
  }
  if (type.includes('transfer_out')) {
    return 'stamp--danger';
  }
  if (type.includes('expense')) {
    return 'stamp--pending';
  }
  return 'stamp--neutral';
}

/** +1 what a movement brings to a custody, -1 what it takes from it, 0 when it moves no money */
export function custodySign(type: string): 1 | -1 | 0 {
  switch (type) {
    case 'custody_out':
    case 'custody_transfer_in':
    case 'recovery':
    case 'donation':
    case 'external_donation':
      return 1;
    case 'expense':
    case 'custody_return':
    case 'custody_transfer_out':
      return -1;
    default:
      return 0;
  }
}

/** the same for a treasury: what happens inside a custody does not touch it */
export function treasurySign(type: string, custodyId: number | null): 1 | -1 | 0 {
  switch (type) {
    case 'custody_return':
    case 'transfer_in':
      return 1;
    case 'custody_out':
    case 'transfer_out':
      return -1;
    case 'donation':
      return custodyId === null ? 1 : 0;
    case 'expense':
      return custodyId === null ? -1 : 0;
    default:
      return 0;
  }
}

/** the ledger's money colour for a sign */
export function signClass(sign: 1 | -1 | 0): string {
  return sign === 0 ? '' : sign > 0 ? 'money money--pos' : 'money money--neg';
}

/** the custody ledgers' money colour */
export function journalMoneyClass(type: string): string {
  return signClass(custodySign(type));
}
