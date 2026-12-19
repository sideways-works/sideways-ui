### What happened

Pushing a branch with a 200 MB pack fails after the upload finishes. @dana-k saw it on #4312 too, and PROJ-118 tracks the limit.

### Steps

1. Clone `acme/tools`
2. Run `git push origin feat/big`
3) Wait for the progress bar

- [x] Checked the docs
- [ ] Tried with `--no-thin`
* [ ] Asked in the forum

<details>
<summary>Server log</summary>

```log
2026-12-01T10:02:11Z error push rejected: object 9f3c… missing
2026-12-01T10:02:11Z warn  retrying (2/3)
```

</details>

| Client | Version | Result |
|:-------|:-------:|-------:|
| git    | 2.47.1  | fails  |
| jgit   | 7.1     | works \| sometimes |

> [!WARNING]
> Pushes over 100 MB **always** fail.

> Quoted reply
> > nested quote

The cost is $O(n \log n)$ and[^1]:

$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$

```mermaid
graph TD; A-->B;
```

[^1]: Measured on the test box.
