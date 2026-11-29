const offlineText = 'Live planes offline: receiver not connected';
const emptyText = 'No planes in range of my antenna right now';
// After connecting, wait this long before calling the sky empty, so the first messages can arrive.
const emptyGraceMs = 5_000;

interface UpdateStatusProps {
  /** How many aircraft are on screen. */
  planeCount: number;
}

/** Drives the corner badge: relay down, or relay up but no planes in range. */
export const initStatus = () => {
  const badge = document.querySelector<HTMLElement>('.status-badge')!; // always in index.html

  // undefined while connecting the first time, null while the relay is down.
  let connectedAt: number | null | undefined;

  /** Pass to initSocket: records when the relay connects or drops. */
  const onStatus = (connected: boolean): void => {
    connectedAt = connected ? performance.now() : null;
  };

  /** Call every frame: shows the right message, or hides the badge. */
  const updateStatus = ({ planeCount }: UpdateStatusProps): void => {
    let text: string | undefined;
    if (connectedAt === null) text = offlineText;
    else if (connectedAt !== undefined && planeCount === 0 && performance.now() - connectedAt > emptyGraceMs)
      text = emptyText;

    badge.hidden = text === undefined;
    if (text && badge.textContent !== text) badge.textContent = text;
  };

  return { onStatus, updateStatus };
};
