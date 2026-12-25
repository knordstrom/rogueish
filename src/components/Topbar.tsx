type TopbarProps = {
  name: string;
  version: string;
};

export function Topbar({ name, version }: TopbarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          @
        </span>
        <h1>{name}</h1>
        <span className="version">v{version}</span>
      </div>
      <p className="topbar-note">Foundation shell — game systems arrive in later iterations.</p>
    </header>
  );
}
