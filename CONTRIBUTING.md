# Contributing

Bug reports, ideas and pull requests are welcome. For a large change, open an issue first so we can agree on the approach.

1. Fork the repository and make a branch.
2. Set it up with [Run it locally](README.md#run-it-locally).
3. Make the change, with a test when it changes behaviour.
4. Run `npm test` and `npm run build`.
5. Open a pull request that says what changed and why.

After a contract change, also run `npm run compile` and `npm run mobile:assets`. The website and both phone apps share one ABI.

GitHub Actions builds and tests the phone apps, so you can change the iPhone app without a Mac.

Never commit a private key, a recovery phrase or a signing key.
