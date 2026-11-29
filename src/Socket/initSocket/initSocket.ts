interface InitSocketProps {
  /** Called with each raw JSON message from the relay. */
  onMessage: (raw: string) => void;
}

/** Connects to the relay WebSocket and reconnects whenever it closes. */
export const initSocket = ({ onMessage }: InitSocketProps) => {
  // ?relay=ws://host:port overrides the default Pi address.
  const relayUrl =
    new URLSearchParams(location.search).get('relay') ??
    'ws://192.168.0.184:3001';

  // Chrome throws at once for ws:// on an HTTPS page; don't let that stop the map loading.
  let socket: WebSocket;
  try {
    socket = new WebSocket(relayUrl);
  } catch (error) {
    console.warn(`relay: can't connect to ${relayUrl}`, error);
    return;
  }
  socket.onopen = () => console.log(`relay: ${relayUrl}`);
  socket.onmessage = (event) => onMessage(event.data as string);
  socket.onerror = () => socket.close(); // close() fires onclose, which reconnects
  // Reconnect 2 s after the socket closes (relay restart, wifi drop).
  socket.onclose = () => setTimeout(() => initSocket({ onMessage }), 2000);
};
