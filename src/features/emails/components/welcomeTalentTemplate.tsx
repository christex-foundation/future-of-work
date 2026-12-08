import { styles } from '../utils/styles';

export const WelcomeTalentTemplate = () => {
  return (
    <div style={styles.container}>
      <p style={styles.textWithMargin}>
        OK let&apos;s get this out of the way.
      </p>
      <p style={styles.text}>Even though this is an automated email...</p>
      <p style={styles.text}>
        We just wanted to say hey and let you know that this is from a real
        team.
      </p>
      <p style={styles.text}>
        We&apos;re the Future of Work team. We might not know you personally
        yet, but we&apos;re glad you&apos;re here.
      </p>
      <p style={styles.text}>
        You have our word that we&apos;ll be respectful of your inbox and only
        email you when we have some fresh new opportunities or a big
        announcement that we want to tell you about.
      </p>
      <p style={styles.text}>
        <strong>One favor before we go: </strong> reply to this email and let us
        know why you joined Future of Work!
      </p>
      <p style={styles.text}>Would love to learn more about you.</p>

      <p style={styles.salutation}>
        Talk soon, <br />
        The Future of Work team
      </p>
    </div>
  );
};
