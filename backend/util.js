// util.js — tiny helpers shared by all routes.

// Wrap an async handler so rejections reach Express's error middleware.
const ah = fn => (req, res, next) => fn(req, res, next).catch(next);

// Throw this for client mistakes; the error middleware turns it into a response.
const httpError = (status, message) => Object.assign(new Error(message), { status });
const bad = message => httpError(400, message);

// Strict positive-integer check for ids/quantities (rejects "3abc", 1.5, 0).
const posInt = v => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Map MariaDB errors to HTTP statuses. Messages from SIGNAL (45000) and
// constraint violations are safe to show and are surfaced to the UI as-is.
function fromDbError(err) {
  if (err.sqlState === '45000')                        return [409, err.sqlMessage];
  switch (err.code) {
    case 'ER_DUP_ENTRY':                               return [409, 'That already exists (duplicate phone number, name or payment).'];
    case 'ER_ROW_IS_REFERENCED_2':                     return [409, 'Cannot delete: other records still reference this row.'];
    case 'ER_NO_REFERENCED_ROW_2':                     return [400, 'Referenced record does not exist.'];
    case 'ER_LOCK_DEADLOCK':
    case 'ER_LOCK_WAIT_TIMEOUT':                       return [409, 'The canteen is busy, please try again.'];
    case 'ER_DATA_TOO_LONG':
    case 'ER_WARN_DATA_OUT_OF_RANGE':                  return [400, 'A value is too long or too large.'];
    case 'ER_CONSTRAINT_FAILED':
    case 'ER_CHECK_CONSTRAINT_VIOLATED':               return [400, err.sqlMessage];
    default:                                           return null;
  }
}

module.exports = { ah, httpError, bad, posInt, fromDbError };
