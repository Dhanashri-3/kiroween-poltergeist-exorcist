import './common.jsx';

const LABELS = {
  connected: 'Live updates on',
  connecting: 'Connecting to live updates',
  disconnected: 'Live updates interrupted, reconnecting',
  closed: 'Live updates stopped',
};

export default function ConnectionStatus({ status, error, lastSeq }) {
  const known = status in LABELS ? status : 'connecting';
  return (
    <div data-testid="connection">
      <div role="status" aria-live="polite" data-testid="connection-status" data-status={known}
        className={`connection connection--${known}`}
        title={typeof lastSeq === 'number' ? `Event stream: ${known}, last seq ${lastSeq}` : `Event stream: ${known}`}>
        <strong>{LABELS[known]}</strong>
      </div>
      {error ? <div role="alert" className="alert" data-testid="connection-error">{error}</div> : null}
    </div>
  );
}
