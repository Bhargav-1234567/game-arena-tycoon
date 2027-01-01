import { ZodError } from 'zod';
import { environmentKeys } from './config.js';

const stages = {
  environment: 'Environment configuration is invalid or unavailable.',
  connection: 'Could not connect to MongoDB. Check network access and database availability.',
  authentication: 'MongoDB authentication failed. Check credentials and the authentication database.',
  replica: 'Could not validate the MongoDB replica set or sharded cluster.',
  indexes: 'MongoDB index initialization failed.',
  server: 'Could not initialize the API server.'
};

const names = new Set([
  'Error', 'TypeError', 'RangeError', 'SyntaxError', 'ZodError', 'ConfigurationError',
  'MongoError', 'MongoServerError', 'MongoNetworkError', 'MongoNetworkTimeoutError',
  'MongoParseError', 'MongoInvalidArgumentError', 'MongoServerSelectionError',
  'MongooseError', 'MongooseServerSelectionError', 'MongoTopologyClosedError',
  'MongoMissingCredentialsError', 'MongoCompatibilityError', 'MongoRuntimeError'
]);
const messages = new Map([
  ['EADDRINUSE', 'The configured server port is already in use.'],
  ['EACCES', 'Permission denied during initialization.'],
  ['ENOTFOUND', 'DNS could not resolve the MongoDB host.'],
  ['ECONNREFUSED', 'MongoDB refused the connection.'],
  ['ETIMEDOUT', 'The MongoDB connection timed out.'],
  ['ECONNRESET', 'The MongoDB connection was reset.'],
  ['ERR_TLS_CERT_ALTNAME_INVALID', 'The MongoDB TLS certificate does not match the host.'],
  ['CERT_HAS_EXPIRED', 'The TLS certificate has expired.'],
  ['REPLICA_SET_REQUIRED', 'Transactions require a replica set or sharded cluster.'],
  [13, 'MongoDB denied permission for the requested operation.'],
  [85, 'MongoDB index options conflict with an existing index.'],
  [86, 'MongoDB index keys conflict with an existing index.'],
  [11000, 'Duplicate values violate a unique index.']
]);

class IndexFailure extends Error {
  constructor(collection, cause) {
    super('Index initialization failed', { cause });
    this.collection = collection;
  }
}

export async function initializeIndex(collection, run) {
  try { return await run(); }
  catch (error) { throw new IndexFailure(collection, error); }
}

// Driver messages, stacks, validation inputs and even arbitrary string codes can contain secrets.
// Emit only known labels and descriptions. Never pass an exception object to the logger.
export function startupDiagnostic(stage, failure) {
  const index = failure instanceof IndexFailure;
  const error = index ? failure.cause : failure;
  if (index) stage = 'indexes';
  const causes = [error];
  if (error?.reason?.servers instanceof Map) {
    for (const server of error.reason.servers.values()) causes.push(server?.error);
  }
  for (let i = 0; i < causes.length && i < 20; i++) {
    if (causes[i]?.cause && !causes.includes(causes[i].cause)) causes.push(causes[i].cause);
  }
  const auth = causes.find(e => e?.code === 18 || e?.codeName === 'AuthenticationFailed' ||
    e?.name === 'MongoMissingCredentialsError' || /authentication failed|bad auth|auth failed/i.test(e?.message ?? ''));
  if (auth && stage !== 'environment') stage = 'authentication';
  const source = auth ?? causes.find(e => messages.has(e?.code)) ?? error;
  const code = source?.code;
  const result = {
    stage,
    name: names.has(source?.name) ? source.name : 'Error',
    code: messages.has(code) || Number.isSafeInteger(code) ? code : 'UNKNOWN',
    message: stage === 'authentication' ? stages.authentication : messages.get(code) ?? stages[stage]
  };
  if (index && ['players', 'paid_grants', 'financial_ledger', 'play_orders'].includes(failure.collection)) {
    result.collection = failure.collection;
  }
  if (stage === 'environment') {
    const variables = error instanceof ZodError ? error.issues.map(issue => issue.path[0]) : error?.variables;
    if (Array.isArray(variables)) {
      result.variables = [...new Set(variables.filter(key => environmentKeys.has(key)))];
      result.code = 'INVALID_CONFIGURATION';
      result.message = 'Missing, invalid or incompatible environment variables.';
    }
  }
  return result;
}
