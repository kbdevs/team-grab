import dgram from "node:dgram";
import { once } from "node:events";
import { expect, onTestFinished, test } from "vite-plus/test";
import { waitUntilKnown } from "../src/wait-until-resolvable.js";

const HEADER_LENGTH_BYTES = 12;
const NO_SUCH_NAME = Buffer.from([0x81, 0x83]);
const FOUND = Buffer.from([0x81, 0x80]);
// Points back at the question's name, then: A record, internet, 60 seconds, 192.0.2.1.
const ADDRESS_RECORD = Buffer.from("c00c00010001 0000003c0004 c0000201".replaceAll(" ", ""), "hex");

interface NameServer {
  addresses: string[];
  getQueryCount: () => number;
}

// Says there is no such name until it has been asked a few times.
const startNameServer = async (missCount: number): Promise<NameServer> => {
  let queryCount = 0;
  const socket = dgram.createSocket("udp4");
  socket.on("message", (query, sender) => {
    queryCount += 1;
    const isFound = queryCount > missCount;
    const questionEnd = query.indexOf(0, HEADER_LENGTH_BYTES) + 5;
    const counts = Buffer.from([0, 1, 0, isFound ? 1 : 0, 0, 0, 0, 0]);
    socket.send(
      Buffer.concat([
        query.subarray(0, 2),
        isFound ? FOUND : NO_SUCH_NAME,
        counts,
        query.subarray(HEADER_LENGTH_BYTES, questionEnd),
        isFound ? ADDRESS_RECORD : Buffer.alloc(0),
      ]),
      sender.port,
      sender.address,
    );
  });
  socket.bind(0, "127.0.0.1");
  await once(socket, "listening");
  onTestFinished(() => void socket.close());
  return {
    addresses: [`127.0.0.1:${socket.address().port}`],
    getQueryCount: () => queryCount,
  };
};

test("waits until every name server knows a new link", async () => {
  const [quickServer, slowServer] = await Promise.all([startNameServer(0), startNameServer(2)]);
  const isKnown = await waitUntilKnown("calm-river.trycloudflare.com", [
    quickServer.addresses,
    slowServer.addresses,
  ]);
  expect(isKnown).toBe(true);
  expect(slowServer.getQueryCount()).toBe(3);
});

test("goes to a name server's next address when one doesn't answer", async () => {
  const silentSocket = dgram.createSocket("udp4").bind(0, "127.0.0.1");
  await once(silentSocket, "listening");
  onTestFinished(() => void silentSocket.close());
  const server = await startNameServer(0);
  const silentAddress = `127.0.0.1:${silentSocket.address().port}`;
  const isKnown = await waitUntilKnown("calm-river.trycloudflare.com", [
    [silentAddress, ...server.addresses],
  ]);
  expect(isKnown).toBe(true);
});
