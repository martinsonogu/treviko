import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy | Treviko",
  description: "How Treviko collects, uses, shares and protects your information.",
};

const email = <a href="mailto:hello@treviko.fit">hello@treviko.fit</a>;

export default function PrivacyPage() {
  return (
    <article className="legalPage card" aria-labelledby="privacy-title">
      <header>
        <h1 id="privacy-title">Privacy policy</h1>
        <p className="muted">Last updated: 23 December 2026</p>
      </header>
      <p>
        This policy explains what information Treviko collects when you use treviko.fit, how we use
        it, who we share it with and the choices you have. In this policy, “Treviko”, “we” and “us”
        mean the team that runs treviko.fit.
      </p>

      <h2>Who we are</h2>
      <p>
        Treviko is a fitness app with an AI coach called Kivo. We are responsible for the personal
        information described in this policy. You can contact us about privacy at any time at{" "}
        <strong>{email}</strong>.
      </p>

      <h2>What we collect</h2>
      <h3>Account details</h3>
      <ul>
        <li>
          Your email address and password. Passwords are handled by our authentication provider and
          stored in encrypted (hashed) form. We never see them.
        </li>
        <li>An optional display name.</li>
      </ul>
      <h3>Training preferences</h3>
      <ul>
        <li>
          Your goals, fitness experience, training environment, the equipment you have, training
          days per week, session length and any target muscles you choose.
        </li>
      </ul>
      <h3>Food preferences (optional)</h3>
      <ul>
        <li>
          Your dietary pattern, preferred cuisines, foods you dislike, allergies and allergy notes,
          weekly food budget and meals per day.
        </li>
      </ul>
      <h3>Measurements (optional)</h3>
      <ul>
        <li>Your height, weight and age, if you choose to add them.</li>
      </ul>
      <h3>Training activity</h3>
      <ul>
        <li>
          Your training plans, the workouts you start and finish, the sets, reps and loads you log,
          and any workout feedback.
        </li>
      </ul>
      <h3>Conversations with Kivo</h3>
      <ul>
        <li>
          The messages you send Kivo, its replies, and the plan and meal-plan proposals it creates,
          including whether you confirmed or rejected them.
        </li>
      </ul>
      <h3>Usage records</h3>
      <ul>
        <li>
          For each Kivo request we record the date and time, the AI model used, how much text was
          processed and an estimated cost. These records do not contain your messages. We use them
          to keep the service within fair-use limits.
        </li>
      </ul>
      <h3>Technical information</h3>
      <ul>
        <li>Sign-in cookies that keep you logged in.</li>
        <li>
          Temporary storage in your browser that keeps unsaved workout entries safe if a page
          reloads. It is cleared when you save or close the tab.
        </li>
        <li>
          Standard technical logs (such as IP address, browser type and the time of a request) that
          our hosting provider keeps to run and secure the service.
        </li>
      </ul>
      <p>We do not use advertising or analytics trackers, and we do not sell your information.</p>

      <h2>Health information</h2>
      <p>
        Some of what you can share with Treviko is health-related, such as allergies, weight, height
        and your training activity. Except for the training details needed to build a plan, adding
        this information is optional. By adding it, you agree to us using it for the purposes in
        this policy. You can remove it or change it at any time in your profile, or delete your
        account.
      </p>

      <h2>How we use your information</h2>
      <p>We use your information to:</p>
      <ul>
        <li>create and secure your account and keep you signed in</li>
        <li>build and adjust your training plans and, if you ask for it, meal ideas</li>
        <li>let Kivo answer your questions using your saved preferences</li>
        <li>record your workouts and show your progress</li>
        <li>apply fair-use and safety limits, prevent abuse and keep the service secure</li>
        <li>fix problems and keep the service running</li>
        <li>reply to you when you contact us</li>
      </ul>
      <p>
        <strong>Legal bases (UK and EU users).</strong> We use your information because it is needed
        to provide the service you signed up for (contract), with your explicit consent for
        health-related information you choose to add, and for our legitimate interests in keeping
        the service secure and preventing misuse.
      </p>

      <h2>Kivo and AI</h2>
      <p>
        When you message Kivo, we send your message, recent messages from the same conversation and
        the parts of your profile Kivo needs to answer to our AI provider, <strong>OpenAI</strong>,
        which generates the reply. Depending on the question, that can include your goals,
        experience, equipment, training days, dietary preferences, allergies, food budget and, where
        relevant, details of your training plan or workouts.
      </p>
      <p>We do not send your height or weight to the AI provider.</p>
      <p>
        We send these requests with OpenAI’s storage option turned off. OpenAI may still keep
        requests for a limited time to monitor for abuse, under its own policies, and states that it
        does not use API data to train its models by default.
      </p>
      <p>
        Kivo’s replies are generated automatically and can be wrong. Nothing changes in your plan
        until you review and confirm it.
      </p>

      <h2>Who we share information with</h2>
      <p>
        We use these service providers to run Treviko. They process information on our behalf and
        only for that purpose:
      </p>
      <ul>
        <li>
          <strong>Supabase</strong>: database and account sign-in
        </li>
        <li>
          <strong>Vercel</strong>: website hosting
        </li>
        <li>
          <strong>OpenAI</strong>: generating Kivo’s replies
        </li>
      </ul>
      <p>
        We may also share information if the law requires it, or to protect the rights, safety or
        security of our users or the service. If Treviko is ever transferred to a new owner, your
        information would pass to them under this policy.
      </p>

      <h2>Where your information is processed</h2>
      <p>
        Our providers may store or process information outside the UK, including in the United
        States. Where that happens, we rely on the safeguards the law requires, such as the
        providers’ standard data protection terms.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>
          <strong>Your account and saved data</strong> are kept while your account is open.
        </li>
        <li>
          <strong>Kivo conversations</strong> are kept until you delete them or delete your account.
        </li>
        <li>
          <strong>Plan proposals you don’t confirm</strong> expire after 24 hours.
        </li>
        <li>
          <strong>Fair-use records</strong> used to limit request rates are deleted within minutes.
          Usage records are kept with your account.
        </li>
      </ul>
      <p>
        When you delete your account, we permanently delete your account, preferences,
        conversations, plans, meal plans and usage records from our application database. Copies in
        our providers’ backups and logs are removed on their own schedules.
      </p>

      <h2>Your rights and choices</h2>
      <p>You can:</p>
      <ul>
        <li>
          <strong>see and update</strong> your details at any time in your profile and settings
        </li>
        <li>
          <strong>delete conversations</strong> with Kivo from your conversation history
        </li>
        <li>
          <strong>delete your account</strong> in Settings → Privacy &amp; account
        </li>
        <li>
          <strong>ask us</strong> for a copy of your information, to correct it, to restrict or
          object to how we use it, or to withdraw your consent, by emailing {email}
        </li>
      </ul>
      <p>
        We’ll reply within one month. If you’re in the UK and unhappy with how we’ve handled your
        information, you can complain to the Information Commissioner’s Office (
        <a href="https://ico.org.uk">ico.org.uk</a>). If you’re in the EU, you can contact your
        local data protection authority.
      </p>

      <h2>Cookies</h2>
      <p>
        We only use cookies that are needed to keep you signed in and keep your account secure. We
        don’t use advertising or analytics cookies, so there’s nothing to opt in or out of.
      </p>

      <h2>Age requirement</h2>
      <p>
        You must be at least 18 to use Treviko. If you believe someone under 18 has created an
        account, contact us and we’ll delete it.
      </p>

      <h2>Security</h2>
      <p>
        We protect your information with encrypted connections, access controls that keep each
        person’s data separate, and limits on who can reach the systems that store it. No service
        can be completely secure, so please use a unique password. If you think your account has
        been compromised, change your password and contact us.
      </p>

      <h2>Changes to this policy</h2>
      <p>
        If we change this policy, we’ll update the date at the top. If the changes are significant,
        we’ll let you know in the app or by email before they take effect.
      </p>

      <h2>Contact</h2>
      <p>
        Questions or requests: <strong>{email}</strong>
      </p>
    </article>
  );
}
