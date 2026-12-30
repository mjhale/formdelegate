# Disposable previews

These files are for isolated preview releases with synthetic data. Normal
development, test and production releases do not load them.

In a disposable source checkout, copy `preview/runtime.exs` to
`config/runtime.exs` and `preview/seeds.exs` to
`priv/repo/preview_seeds.exs` before building the Phoenix release.
Keep both files from the same revision.

Set `PREVIEW_HOST` to the preview hostname without a scheme. Supply
fresh `DB_PASSWORD`, `SECRET_KEY_BASE` and `GUARDIAN_SECRET` values.
Use a dedicated PostgreSQL service named `db` with database
`fd_actions_preview` and user `postbox`. It must have no production access.

For the one-shot initialization job only, supply a generated
`PREVIEW_PASSWORD` of at least 20 bytes and run

```sh
bin/form_delegate eval 'Code.eval_file(Application.app_dir(:form_delegate, "priv/repo/preview_seeds.exs"))'
```

The job migrates the database, creates the sample workspace and checks
the existing sample login on repeat runs. Start the API with `bin/server`.
Keep outgoing network access disabled and protect the web origin with
authentication. Use only disposable credentials.
