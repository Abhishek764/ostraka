import Head from "next/head";

import "../styles/globals.css";
import { OstrakaProvider } from "../Context/OstrakaContext";
import { Error, Gate, GlassLens, NavBar } from "../Components";

const MyApp = ({ Component, pageProps }) => (
  <OstrakaProvider>
    <Head>
      <title>Ostraka</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="theme-color" content="#07120d" />
      <meta property="og:title" content="Ostraka" />
      <meta property="og:description" content="Chat where every message is an Ethereum transaction." />
      <meta property="og:image" content="https://ostraka-two.vercel.app/social.png" />
      <meta name="twitter:card" content="summary_large_image" />
    </Head>
    <a className="skip" href="#main">
      Skip to content
    </a>
    <GlassLens />
    <NavBar />
    <Error />
    <Gate>
      <Component {...pageProps} />
    </Gate>
  </OstrakaProvider>
);

export default MyApp;
