import { Head, Html, Main, NextScript } from "next/document";

const FONTS =
  "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..600&family=DM+Mono:wght@400;500&display=swap";

const DISPLAY_FONT = "https://api.fontshare.com/v2/css?f[]=clash-display@600&display=swap";

const Document = () => (
  <Html lang="en">
    <Head>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={FONTS} />
      <link rel="stylesheet" href={DISPLAY_FONT} />
      <link rel="icon" href="/favicon.ico" sizes="48x48" />
      <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <meta name="application-name" content="Ostraka" />
      <meta name="description" content="Message your friends from your Ethereum wallet." />
    </Head>
    <body>
      <Main />
      <NextScript />
    </body>
  </Html>
);

export default Document;
