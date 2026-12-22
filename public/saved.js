const t = (text, source = '') => ({ text, status: 'Tested', source });
const d = (text, source) => ({ text, status: 'Documented', source });
const u = text => ({ text, status: 'Unverified', source: '' });
const RSV = 'https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification';

export const SAVED = {
  github: {
    app: 'GitHub (basic OAuth app)', difficulty: 'Self-serve', date: '2026-12-23',
    verdict: 'You can set it up right away. You fill in one form and get your app’s ID and secret; in our test nobody had to approve it.',
    audiences: [
      { who: 'Just me', answer: 'Yes', claim: t('Registering the app needed no review. A real sign-in was not tested.') },
      { who: 'My team', answer: 'Unclear', claim: u('Organisations can restrict which OAuth apps reach their data. Not checked here.') },
      { who: 'The public', answer: 'Unclear', claim: u('No review was seen at registration, but public sign-in was not tested.') }],
    scopes: [d('Your app requests scopes when a user signs in.', 'https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps')],
    effort: 'One form (tested)', wait: t('No review seen at registration.'),
    requirements: [t('A GitHub account, an app name, a homepage URL and a redirect URI.')],
    steps: [
      { who: 'You', claim: t('Open Developer settings and create a new OAuth app.', 'https://github.com/settings/developers') },
      { who: 'You', claim: t('Enter the name, homepage and redirect URI, then register.') },
      { who: 'You', claim: t('Generate a client secret and store it safely.') },
      { who: 'Agent can help', claim: u('Write the sign-in code.') }],
    blockers: [{ claim: t('The live form says “Redirect URIs”, which may differ from older instructions.'), whatToDo: 'Put your callback address there.' }],
    notTested: 'A real user signing in, and Marketplace listing.'
  },
  gmail: {
    app: 'Gmail (read a user’s email)', difficulty: 'Review needed', date: '2026-12-23',
    verdict: 'You can try it today, but you can’t launch it today. Google has to check your app before the public can use it properly, because reading email is very private.',
    audiences: [
      { who: 'Just me', answer: 'Yes, with limits', claim: d('Add yourself as a listed test user while the app is in Testing.', 'https://support.google.com/cloud/answer/15549945') },
      { who: 'My team', answer: 'Yes, with limits', claim: d('While testing, up to 100 listed test users can connect.', 'https://support.google.com/cloud/answer/15549945') },
      { who: 'The public', answer: 'Not yet', claim: d('Restricted scopes need verification unless an exception applies.', RSV) }],
    hardest: { scope: 'gmail.readonly', why: d('It is a restricted scope, so a public launch needs Google’s verification.', RSV),
      lighter: { scope: 'gmail.send', claim: d('It only sends messages, and Google lists it as sensitive, a lighter tier than restricted.', 'https://developers.google.com/workspace/gmail/api/auth/scopes'),
        tradeoff: 'Your app cannot read any email.' } },
    scopes: [t('gmail.readonly, which Google lists as a restricted scope.')],
    effort: 'One sitting in Google Cloud (time not measured)', wait: u('Review time: not confirmed.'),
    requirements: [
      d('Restricted scopes need verification unless an exception applies.', RSV),
      d('Storing or sending this data through your servers also needs a security assessment.', RSV),
      d('While testing, up to 100 listed test users can connect.', 'https://support.google.com/cloud/answer/15549945')],
    steps: [
      { who: 'You', claim: t('Create a Google Cloud project and select it. It can be hard to find: search for it in the project picker.') },
      { who: 'You', claim: t('Enable the Gmail API. No billing was needed.') },
      { who: 'You', claim: t('Set up the consent screen with an External audience.') },
      { who: 'You', claim: u('Add yourself as a test user.') },
      { who: 'You', claim: t('Under Data Access, add gmail.readonly and save.') },
      { who: 'You', claim: t('Create a Web application client with your redirect URI.') },
      { who: 'You', claim: t('Store the secret safely. Do not screenshot it.') },
      { who: 'Agent can help', claim: u('Draft the scope justification and privacy policy text.') }],
    blockers: [{ claim: d('Verification is required before a public launch unless an exception applies.', RSV), whatToDo: 'Check whether you really need to read email.' }],
    notTested: 'A user signing in, reading email, or submitting for review.'
  }
};
