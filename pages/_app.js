import Head from "next/head";

import "../styles/globals.css";
import { OstrakaProvider } from "../Context/OstrakaContext";
import { Error, Gate, NavBar } from "../Components";

const MyApp = ({ Component, pageProps }) => (
  <OstrakaProvider>
    <Head>
      <title>Ostraka</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
    </Head>
    <a className="skip" href="#main">
      Skip to content
    </a>
    <NavBar />
    <Error />
    <Gate>
      <Component {...pageProps} />
    </Gate>
  </OstrakaProvider>
);

export default MyApp;
