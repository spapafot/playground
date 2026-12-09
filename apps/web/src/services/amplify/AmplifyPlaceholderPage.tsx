interface AmplifyPlaceholderPageProps {
  title: string;
}

/** Stands in for a page until its builder replaces it; it does not load the design kit. */
export function AmplifyPlaceholderPage({ title }: AmplifyPlaceholderPageProps) {
  return (
    <main className="playground-amplify-placeholder">
      <h1>{title}</h1>
    </main>
  );
}
