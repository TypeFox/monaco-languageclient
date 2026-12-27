/* --------------------------------------------------------------------------------------------
 * Copyright (c) 2024 TypeFox and others.
 * Licensed under the MIT License. See LICENSE in the package root for license information.
 * ------------------------------------------------------------------------------------------ */

import { AbstractMessageReader, type DataCallback, Disposable, MessageReader } from 'vscode-jsonrpc';
import type { IWebSocket } from '../common/types.js';
import { toSocket } from './connection.js';

const isIWebSocket = (webSocket: WebSocket | IWebSocket): webSocket is IWebSocket => {
  return Object.hasOwn(webSocket, '$type');
};

export class WebSocketMessageReader extends AbstractMessageReader implements MessageReader {
  protected readonly socket: IWebSocket;
  protected state: 'initial' | 'listening' | 'closed' = 'initial';
  protected callback: DataCallback | undefined;
  private readonly decoder = new TextDecoder();
  private pendingBlob?: Promise<string>;
  // oxlint-disable-next-line @typescript-eslint/no-explicit-any
  protected readonly events: Array<{ message?: any; error?: any }> = [];

  constructor(webSocket: WebSocket | IWebSocket) {
    super();
    this.socket = isIWebSocket(webSocket) ? webSocket : toSocket(webSocket);
    this.socket.onMessage((message) => this.readMessage(message));
    this.socket.onError((error) => this.fireError(error));
    this.socket.onClose((code, reason) => {
      if (code !== 1000) {
        const error: Error = {
          name: '' + code,
          message: `Error during socket reconnect: code = ${code}, reason = ${reason}`
        };
        this.fireError(error);
      }
      this.fireClose();
    });
  }

  listen(callback: DataCallback): Disposable {
    if (this.state === 'initial') {
      this.state = 'listening';
      this.callback = callback;
      this.drainEvents();
    }
    return {
      dispose: () => {
        if (this.callback === callback) {
          this.state = 'initial';
          this.callback = undefined;
        }
      }
    };
  }

  override dispose() {
    super.dispose();
    this.state = 'initial';
    this.callback = undefined;
    this.pendingBlob = undefined;
    this.events.splice(0, this.events.length);
  }

  private get shouldBuffer(): boolean {
    return this.state === 'initial' || this.pendingBlob !== undefined;
  }

  private drainEvents(): void {
    while (this.state === 'listening' && this.pendingBlob === undefined && this.events.length !== 0) {
      const event = this.events.pop()!;
      if (event.message !== undefined) {
        this.readMessage(event.message);
      } else if (event.error !== undefined) {
        this.fireError(event.error);
      } else {
        this.fireClose();
      }
    }
  }

  private async readBlob(blob: Blob): Promise<void> {
    const pending = blob.text();
    this.pendingBlob = pending;
    let event;
    try {
      event = { message: await pending };
    } catch (error) {
      event = { error };
    }
    if (this.pendingBlob === pending) {
      this.pendingBlob = undefined;
      // Deliver this frame before any messages, errors or close queued while it was decoding.
      this.events.push(event);
      this.drainEvents();
    }
  }

  // oxlint-disable-next-line @typescript-eslint/no-explicit-any
  protected readMessage(message: any): void {
    if (this.shouldBuffer) {
      this.events.splice(0, 0, { message });
    } else if (this.state === 'listening') {
      if (message instanceof Blob) {
        void this.readBlob(message);
        return;
      }
      try {
        const text = message instanceof ArrayBuffer || ArrayBuffer.isView(message) ? this.decoder.decode(message) : message;
        const data = JSON.parse(text);
        this.callback!(data);
      } catch (err) {
        const error: Error = {
          name: '' + 400,
          // oxlint-disable-next-line @typescript-eslint/no-explicit-any
          message: `Error during message parsing, reason = ${typeof err === 'object' ? (err as any).message : 'unknown'}`
        };
        this.fireError(error);
      }
    }
  }

  // oxlint-disable-next-line @typescript-eslint/no-explicit-any
  protected override fireError(error: any): void {
    if (this.shouldBuffer) {
      this.events.splice(0, 0, { error });
    } else if (this.state === 'listening') {
      super.fireError(error);
    }
  }

  protected override fireClose(): void {
    if (this.shouldBuffer) {
      this.events.splice(0, 0, {});
    } else if (this.state === 'listening') {
      super.fireClose();
      this.state = 'closed';
    }
  }
}
