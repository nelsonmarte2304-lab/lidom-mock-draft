import { LIDOM_TEAMS, TeamId } from '../../../shared/types';
export { resolveOriginTeamId } from '../../../shared/rules';

type LogoSize = 'xs' | 'sm' | 'md' | 'lg';

export const TEAM_LOGO_SRC: Record<TeamId, string> = {
  EO: '/logos/EO.png',
  LE: '/logos/LE.png',
  TL: '/logos/TL.jpg',
  AC: '/logos/AC.png',
  GC: '/logos/GC.png',
  TE: '/logos/TE.png',
};

interface TeamLogoProps {
  teamId: TeamId;
  size?: LogoSize;
  className?: string;
}

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-8 h-8',
  lg: 'w-10 h-10',
};

export function TeamLogo({ teamId, size = 'md', className = '' }: TeamLogoProps) {
  const team = LIDOM_TEAMS[teamId];
  const isEagle = teamId === 'AC';

  return (
    <img
      src={TEAM_LOGO_SRC[teamId]}
      alt={team.name}
      title={team.name}
      draggable={false}
      className={`${SIZE_CLASSES[size]} shrink-0 select-none rounded-full bg-white shadow-sm ${
        isEagle
          ? 'p-[2px] object-contain ring-1 ring-slate-200/80 dark:ring-slate-700'
          : 'object-cover'
      } ${className}`}
    />
  );
}
