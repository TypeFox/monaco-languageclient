/* --------------------------------------------------------------------------------------------
 * Licensed under the MIT License. See LICENSE in the package root for license information.
 * ------------------------------------------------------------------------------------------ */

import { describe, expect, test } from 'vitest';
import { WebSocketMessageReader } from 'vscode-ws-jsonrpc';

describe('WebSocketMessageReader', { tags: ['main'] }, () => {
  const message = { jsonrpc: '2.0', method: '语言/🦊' };
  const json = JSON.stringify(message);

  function setup() {
    const socket = {} as WebSocket;
    const reader = new WebSocketMessageReader(socket);
    const received: unknown[] = [];
    reader.onError(() => received.push('error'));
    const send = (data: unknown) => socket.onmessage!(new MessageEvent('message', { data }));
    return { socket, reader, received, send };
  }

  test('decodes UTF-8 buffers and views without reading outside the view', () => {
    const { reader, received, send } = setup();
    reader.listen((data) => received.push(data));
    const bytes = new TextEncoder().encode('!' + json + '!');
    send(bytes.subarray(1, -1));
    send(bytes.buffer.slice(1, -1));
    expect(received).toEqual([message, message]);
  });

  test('delivers buffered Blobs, text, parse errors and close in wire order', async () => {
    const { socket, reader, received, send } = setup();
    const closed = new Promise<void>((resolve) => reader.onClose(resolve));
    send(new Blob([json]));
    send('{"jsonrpc":"2.0","method":"next"}');
    reader.listen((data) => received.push(data));
    send(new Blob(['{']));
    send(new Blob([json]));
    socket.onclose!(new CloseEvent('close', { code: 1000 }));
    await closed;
    expect(received).toEqual([message, { jsonrpc: '2.0', method: 'next' }, 'error', message]);
  });

  test('continues reading after a Blob read fails', async () => {
    const { socket, reader, received, send } = setup();
    const closed = new Promise<void>((resolve) => reader.onClose(resolve));
    const blob = new Blob();
    blob.text = () => Promise.reject(new Error('Unable to read frame'));
    send(blob);
    send(json);
    socket.onclose!(new CloseEvent('close', { code: 1000 }));
    reader.listen((data) => received.push(data));
    await closed;
    expect(received).toEqual(['error', message]);
  });
});
