import type { ReactNode } from "react";
import s from "./soup.module.scss";

const A = ({ to, children }: { to: string; children: ReactNode }) => (
  <a href={to}>{children}</a>
);

/** What is known, what is not, and where it says so. */
export function Notes() {
  return (
    <section className={s.notes} aria-label="What is behind it">
      <details>
        <summary>Soup or juice?</summary>
        <p>
          A press is generous. Nearly all vitamins and minerals go into the
          glass. What stays behind is the fibre, and that is a meal too:
          bacteria turn it into short fatty acids that feed the wall of your
          gut. Gorillas get{" "}
          <A to="https://pubmed.ncbi.nlm.nih.gov/9311957/">
            more than half of their energy
          </A>{" "}
          that way, people{" "}
          <A to="https://pubmed.ncbi.nlm.nih.gov/6320630/">5 to 10 %</A>.
        </p>
        <p>
          And a press gets nothing out of beans, grain, seeds and nuts. Press
          all that is here, more than 4 kg, and 33 of 36 wake up. As a soup, 1
          kg is enough for all.
        </p>
      </details>
      <details>
        <summary>Can a body be cleaned?</summary>
        <p>
          It cleans itself all day: liver, kidneys, lungs, bile. Some things it
          cannot get rid of, like PFAS, the “forever chemicals”. For those there
          is a real trial:{" "}
          <A to="https://pmc.ncbi.nlm.nih.gov/articles/PMC8994130">
            285 firefighters
          </A>{" "}
          gave blood or plasma for a year, and the PFAS in their blood went
          down.
        </p>
        <p>
          Microplastics were{" "}
          <A to="https://pmc.ncbi.nlm.nih.gov/articles/PMC11009876/">
            found in the plaques of arteries
          </A>
          , and the people who had them fell ill more often. In 2026 a company
          that sells the treatment reported that{" "}
          <A to="https://www.prnewswire.com/news-releases/circulate-health-study-finds-plasma-exchange-removes-microplastics-from-the-human-bloodstream-302783701.html">
            exchanging the plasma
          </A>{" "}
          took out 60 % of them, in blood that had many. Whether that makes
          anybody healthier, nobody knows yet.{" "}
          <A to="https://clinicaltrials.gov/study/NCT07658443">
            It is being tested.
          </A>
        </p>
      </details>
      <details>
        <summary>And cancer?</summary>
        <p>
          Growing is normal. Cancer is growing that{" "}
          <A to="https://www.cancer.gov/about-cancer/understanding/what-is-cancer">
            no longer listens
          </A>
          : cells that divide without being told to, and do not stop when they
          are. No soup and no juice cures it. Max Gerson tried with juices and
          coffee enemas. The US National Cancer Institute{" "}
          <A to="https://www.cancer.gov/about-cancer/treatment/cam/patient/gerson-pdq">
            looked at his cases
          </A>{" "}
          and found no proof that it helps, and the enemas{" "}
          <A to="https://www.mskcc.org/cancer-care/integrative-medicine/herbs/gerson-regimen">
            can do serious harm
          </A>
          .
        </p>
        <p>
          What vegetables can do is no small thing: people who eat{" "}
          <A to="https://pmc.ncbi.nlm.nih.gov/articles/PMC8084888">
            about five portions a day
          </A>{" "}
          live longer than people who eat two. So soup, and a doctor. Never
          instead of one.
        </p>
      </details>
      <details>
        <summary>Where do the numbers come from?</summary>
        <p>
          Vitamins, minerals and fibre:{" "}
          <A to="https://fdc.nal.usda.gov/">USDA, SR Legacy</A>. Amino acids,
          both fats, biotin and molybdenum:{" "}
          <A to="https://github.com/ifct2017">
            Indian Food Composition Tables 2017
          </A>{" "}
          of the National Institute of Nutrition in Hyderabad. Every plant card
          names its rows.
        </p>
        <p>
          What a day needs: the{" "}
          <A to="https://www.legislation.gov.uk/eur/2011/1169/annex/XIII">
            EU values
          </A>{" "}
          that are on every packet,{" "}
          <A to="https://iris.who.int/handle/10665/43411">WHO 2007</A> for the
          amino acids (70 kg), and the EFSA for{" "}
          <A to="https://efsa.europa.eu/en/efsajournal/pub/1176">both fats</A>,
          salt and{" "}
          <A to="https://www.efsa.europa.eu/en/press/news/nda100326">fibre</A>.
          Boiling takes half of the vitamin C and folate away, and a sunny
          quarter of an hour{" "}
          <A to="https://orbit.dtu.dk/en/publications/dose-response-effect-of-sunlight-on-vitamin-d2-production-in-agar/">
            fills mushrooms with vitamin D
          </A>
          .
        </p>
      </details>
      <details>
        <summary>What does this leave out?</summary>
        <p>
          Choline, which the tables do not have for every plant. Chloride, which
          comes along with the salt. And how much of it your gut really takes
          in: from kale{" "}
          <A to="https://pubmed.ncbi.nlm.nih.gov/2321572/">
            40 % of the calcium
          </A>
          , from spinach hardly any.
        </p>
        <p>
          It also leaves out you. Children, pregnant women and people who are
          ill need other amounts. With weak kidneys this much potassium is
          dangerous, so ask your doctor first. This is a game about real food,
          it is not medical advice.
        </p>
      </details>
    </section>
  );
}
