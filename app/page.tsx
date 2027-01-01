import FrontPage from "@/app/components/front-page";
import Letters from "@/app/components/letters";
import LoveUniverse from "@/app/components/love-universe";

const title = "Illia Dorosh — Action in Love";
const description =
  "Play a chord, do something kind. An organ, a city made of blocks, a pot of soup and everything else I have built.";

export const metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/", type: "website" },
};

export default function HomePage() {
  return (
    <LoveUniverse letters={<Letters />}>
      <FrontPage />
    </LoveUniverse>
  );
}
