import { Home } from "../components/home";
import { EARLY } from "../components/night";

export default function Page() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <Home />
    </>
  );
}
