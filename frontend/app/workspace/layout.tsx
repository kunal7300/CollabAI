import Script from "next/script";
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Script id="editor-fonts" strategy="beforeInteractive">
        {'window.EXCALIDRAW_ASSET_PATH="/editor/";'}
      </Script>
      {children}
    </>
  );
}
