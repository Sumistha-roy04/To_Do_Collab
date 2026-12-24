interface Props {
  user?: { name: string; avatar: string | null } | null;
  /** Size in Tailwind spacing units (4 = 16px). */
  size?: number;
}

/** Round profile picture, or the first letter of the name when there is no picture. */
export default function Avatar({ user, size = 8 }: Props) {
  const px = size * 4;
  const style = { width: px, height: px };
  if (!user) return <div className="rounded-full bg-gray-600 flex-shrink-0" style={style} />;
  if (user.avatar) return <img src={user.avatar} alt={user.name} className="rounded-full object-cover flex-shrink-0" style={style} />;
  return (
    <div className="rounded-full bg-brand-600/30 flex items-center justify-center flex-shrink-0" style={style} aria-label={user.name}>
      <span className={`${size <= 8 ? 'text-xs' : 'text-sm'} font-bold text-brand-400`}>{user.name[0]?.toUpperCase()}</span>
    </div>
  );
}
