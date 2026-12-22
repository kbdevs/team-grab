// The parts of the Cloudflare Workers runtime the comment server uses.

interface SqlCursor<Row> {
  one: () => Row;
  toArray: () => Row[];
}

export interface SqlStorage {
  databaseSize: number;
  exec: <Row>(query: string, ...values: Array<string | number>) => SqlCursor<Row>;
}

export interface DurableObjectState {
  storage: { sql: SqlStorage };
}

interface DurableObjectStub {
  fetch: (request: Request) => Promise<Response>;
}

interface DurableObjectId {
  toString: () => string;
}

export interface DurableObjectNamespace {
  idFromName: (name: string) => DurableObjectId;
  get: (id: DurableObjectId) => DurableObjectStub;
}
