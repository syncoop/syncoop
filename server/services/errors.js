/** Some estates must be completed before an amount can be divided between them. */
export class EstateSharesError extends Error {
  constructor(field, estates) {
    const nums = estates.map(estate => estate.num).join(', ');
    super((field === 'resident' ? 'The number of residents' : 'The fraction') + ' is missing on the following estates: ' + nums);
    this.status = 422;
    this.code = 'estate_shares_missing';
    this.field = field;
    this.estates = estates.map(({ _id, num }) => ({ _id, num }));
  }
}

/** A valid request which is refused by a rule: the code allows the client to translate the reason. */
export class RuleError extends Error {
  constructor(code, message) {
    super(message);
    this.status = 422;
    this.code = code;
  }
}

/** The request cannot be accepted as it is, the message explains why. */
export class InvalidRequestError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}
