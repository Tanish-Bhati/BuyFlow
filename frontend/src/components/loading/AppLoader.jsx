function AppLoader({ isLoading }) {
  return (
    <div
      className={`app-loader${isLoading ? "" : " is-ready"}`}
      aria-hidden={!isLoading}
      aria-busy={isLoading}
    >
      {isLoading && (
        <div className="app-loader-content" role="status" aria-live="polite">
          <div className="app-loader-brand">
            <span className="app-loader-mark" aria-hidden="true">
              B
            </span>
            <span>BUYFLOW</span>
          </div>
          <p>Loading...</p>
          <div className="app-loader-track" aria-hidden="true">
            <span />
          </div>
        </div>
      )}
    </div>
  );
}

export default AppLoader;
