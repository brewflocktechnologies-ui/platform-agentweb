// The heartbeat's clock (see `every` in chatWork.ts): told the interval once, it ticks until terminated.
onmessage = (e: MessageEvent<number>) => setInterval(() => postMessage(null), e.data)
