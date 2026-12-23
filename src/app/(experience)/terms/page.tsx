import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of use | Treviko",
  description: "The terms that apply to your use of Treviko.",
};

const email = <a href="mailto:hello@treviko.fit">hello@treviko.fit</a>;

export default function TermsPage() {
  return (
    <article className="legalPage card" aria-labelledby="terms-title">
      <header>
        <h1 id="terms-title">Terms of use</h1>
        <p className="muted">Last updated: 23 December 2026</p>
      </header>
      <p>
        These terms apply to your use of Treviko at treviko.fit. By creating an account or using
        Treviko, you agree to them. If you don’t agree, please don’t use Treviko.
      </p>

      <h2>Who can use Treviko</h2>
      <p>You must be at least 18 years old to use Treviko.</p>

      <h2>Not medical advice</h2>
      <p>
        Treviko, including Kivo, provides general fitness and nutrition information. It is not
        medical advice and does not diagnose or treat any condition.
      </p>
      <ul>
        <li>
          Talk to a doctor or qualified professional before starting a new exercise or eating plan,
          especially if you have a health condition, an injury or are pregnant.
        </li>
        <li>
          Start with light weights, use good technique, and stop if anything causes pain, dizziness
          or discomfort.
        </li>
        <li>
          If you have allergies, always check food labels and ingredients yourself. Treviko can’t
          guarantee that any food or meal idea is free from allergens.
        </li>
      </ul>

      <h2>About Kivo</h2>
      <p>
        Kivo’s replies are generated automatically by AI. They can be incomplete or wrong. Use your
        own judgement, and don’t rely on Kivo for decisions about your health. Kivo never changes
        your plan without your confirmation, so review its suggestions before you accept them.
      </p>

      <h2>Your account</h2>
      <p>
        Keep your password secure and don’t share your account. You’re responsible for what happens
        under your account. Tell us at {email} if you think someone else has accessed it.
      </p>

      <h2>Using Treviko fairly</h2>
      <p>You agree not to:</p>
      <ul>
        <li>break the law or use Treviko to harm anyone</li>
        <li>try to access other people’s accounts or data</li>
        <li>interfere with, overload or attack the service, or get around its usage limits</li>
        <li>use automated tools to scrape the service or misuse Kivo</li>
        <li>use Kivo to create harmful, abusive or illegal content</li>
      </ul>
      <p>We may limit, suspend or close accounts that break these terms.</p>

      <h2>Your content</h2>
      <p>
        Your preferences, workouts and messages remain yours. You give us permission to store and
        process them to provide the service, as described in our Privacy policy.
      </p>

      <h2>Open-source code</h2>
      <p>
        Treviko’s source code is published under the MIT licence at{" "}
        <a href="https://github.com/martinsonogu/treviko">github.com/martinsonogu/treviko</a>. That
        licence covers the code. These terms cover your use of the hosted service at treviko.fit.
      </p>

      <h2>Availability and changes</h2>
      <p>
        Treviko is in active development. Features may change, and the service may sometimes be
        unavailable. We may update or stop parts of the service, and we’ll try to give notice of
        significant changes.
      </p>

      <h2>Our responsibility to you</h2>
      <p>
        We provide Treviko free of charge and “as is”, without promises that it will always be
        available, error-free or suitable for your particular goals. To the extent the law allows,
        we are not responsible for injuries, losses or damages arising from your use of Treviko,
        including from following its workouts, meal ideas or Kivo’s suggestions. Nothing in these
        terms limits any rights you have under consumer law that can’t be excluded, or our liability
        for death or personal injury caused by our negligence.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using Treviko and delete your account at any time in Settings → Privacy &amp;
        account. We may close accounts that break these terms or that we’re required to close by
        law.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        If we change these terms, we’ll update the date at the top. If the changes are significant,
        we’ll let you know in the app or by email. If you keep using Treviko after changes take
        effect, the new terms apply.
      </p>

      <h2>Governing law</h2>
      <p>
        These terms are governed by the law of England and Wales. If you live elsewhere in the UK or
        in the EU, you can also rely on the consumer protection laws of where you live.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms: <strong>{email}</strong>
      </p>
    </article>
  );
}
