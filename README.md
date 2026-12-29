# Veyra TextMate grammar

Use [`syntaxes/veyra.tmLanguage.json`](syntaxes/veyra.tmLanguage.json) to highlight
[`.vey` programs](https://github.com/veyra-lang/veyra) in a TextMate-compatible
editor. Associate the extension `.vey` with the scope `source.veyra`.

The grammar covers function and module declarations, fields and buffers,
control flow, nested comments, escaped strings, Unicode names, ranges,
decimal integers with the `n` suffix, and time and angle units.
It colors the source as written. Use `veyra check` to validate types and units.

## Test

Install Node.js 20 or later, then run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm test
```

The tests tokenize source lines with VS Code's TextMate engine and Oniguruma.
They check the resulting scopes, including how tokenization resumes after nested
comments and an unfinished string.

## References

- [Language guide](https://github.com/veyra-lang/veyra/blob/main/docs/language.md)
- [Syntax reference](https://github.com/veyra-lang/labs/blob/main/manual/grammar.md)

## License

The grammar and tests in this repository are independently written and
available under the [MIT license](LICENSE).
