import { usePlayer } from '@/store/player';

/** The three bars of what is being played, wherever it is listed: they stand still while it is paused. */
export function NowBars(props: React.HTMLAttributes<HTMLSpanElement>) {
  const playing = usePlayer((s) => s.status === 'playing');
  return <span className={`eq-bars${playing ? '' : ' paused'}`} {...props}><i /><i /><i /></span>;
}
