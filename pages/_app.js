import "../styles/globals.css";
import { ChatAppProvider } from "../Context/ChatAppContext";
import { Error, Gate, NavBar } from "../Components";

const MyApp = ({ Component, pageProps }) => (
  <ChatAppProvider>
    <a className="skip" href="#main">
      Skip to content
    </a>
    <NavBar />
    <Error />
    <Gate>
      <Component {...pageProps} />
    </Gate>
  </ChatAppProvider>
);

export default MyApp;
