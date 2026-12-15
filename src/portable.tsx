import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Discovery } from "./DiscoveryView";
import { Link } from "./serial";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/geist";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import "./demo.css";
import "./tools.css";
import "./discovery.css";
const link = new Link();
function Portable() {
  const [busy, wait] = useState(false);
  return (
    <div className="toolsPage">
      <header>
        <div className="bar">
          <strong className="brand">Dabao Processor Lab</strong>
          <span>Offline explorer · Recorded measurements</span>
          <a className="right" href="https://github.com/anshitraj/dabao">
            Source and live setup ↗
          </a>
        </div>
      </header>
      <main>
        <Discovery
          visible
          offline
          connected={false}
          live={false}
          link={link}
          busy={busy}
          wait={wait}
        />
      </main>
    </div>
  );
}
createRoot(document.getElementById("app")!).render(<Portable />);
