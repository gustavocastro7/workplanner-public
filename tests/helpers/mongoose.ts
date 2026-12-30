// Minimal stand-in for a chainable, thenable Mongoose Query (find().sort().skip().limit().lean()).
export function mockQuery<T>(result: T) {
  const chain = {
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: () => chain,
    populate: () => chain,
    select: () => chain,
    then: (resolve: (value: T) => void) => resolve(result),
  }
  return chain
}
