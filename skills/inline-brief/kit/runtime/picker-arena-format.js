/**
 * Pure statistics and Markdown/JSON formatting for <ib-picker mode="arena">.
 * A vote is { task, left: {id, group}, right: {id, group}, verdict, tags, comment } with
 * verdict one of left | right | tie | both_bad | skip.
 */

function arenaOneLine(s) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}

function arenaWinner(vote) {
  if (vote.verdict === "left") return vote.left.group;
  if (vote.verdict === "right") return vote.right.group;
  return null;
}

// Win rate = (wins + 0.5 x ties) / (wins + losses + ties + both bad). Skips never count.
function arenaStats(votes, groups) {
  const rows = new Map(groups.map((g) => [g, { group: g, wins: 0, losses: 0, ties: 0, bothBad: 0, wonTags: {}, lostTags: {} }]));
  const bump = (bag, tags) => tags.forEach((t) => (bag[t] = (bag[t] || 0) + 1));
  for (const v of votes) {
    const l = rows.get(v.left.group);
    const r = rows.get(v.right.group);
    if (!l || !r || v.verdict === "skip") continue;
    if (v.verdict === "left" || v.verdict === "right") {
      const [win, lose] = v.verdict === "left" ? [l, r] : [r, l];
      win.wins += 1;
      lose.losses += 1;
      bump(win.wonTags, v.tags);
      bump(lose.lostTags, v.tags);
    } else if (v.verdict === "tie") {
      l.ties += 1;
      r.ties += 1;
    } else {
      l.bothBad += 1;
      r.bothBad += 1;
      bump(l.lostTags, v.tags);
      bump(r.lostTags, v.tags);
    }
  }
  return Array.from(rows.values()).map((row) => {
    const total = row.wins + row.losses + row.ties + row.bothBad;
    return { ...row, total, winRate: total ? (row.wins + 0.5 * row.ties) / total : null };
  });
}

function arenaRawVotes(votes) {
  return votes.map((v) => ({
    task: v.task,
    left: { id: v.left.id, group: v.left.group },
    right: { id: v.right.id, group: v.right.group },
    verdict: v.verdict,
    winner: arenaWinner(v),
    tags: v.tags.slice(),
    comment: v.comment,
  }));
}

function createArenaFormatter(cfg) {
  const md = cfg.ui.md;
  const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  const cell = (s) => arenaOneLine(s).replace(/\|/g, "\\|");
  const pct = (x) => (x === null ? "—" : `${(x * 100).toFixed(1)}%`);
  const quote = (text) =>
    text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => (l.trimEnd() ? `  > ${l.trimEnd()}` : "  >"))
      .join("\n");
  const groups = Array.from(new Set(cfg.options.map((o) => o.group)));

  function tagList(bag) {
    const items = cfg.tags.filter((t) => bag[t]).sort((a, b) => bag[b] - bag[a]);
    return items.length ? items.map((t) => `${cell(t)} ×${bag[t]}`).join(", ") : md.none;
  }

  function verdictText(v) {
    if (v.verdict === "left") return fill(md.wins, { group: cell(v.left.group) });
    if (v.verdict === "right") return fill(md.wins, { group: cell(v.right.group) });
    return { tie: md.tie_, both_bad: md.bad_, skip: md.skip_ }[v.verdict];
  }

  function progressLine(done, total, skipped) {
    const base = fill(md.progress, { done, total });
    return skipped ? `${base} (${fill(md.skipped, { n: skipped })})` : base;
  }

  function formatMarkdown(votes, total) {
    if (!votes.length) return "";
    const stats = arenaStats(votes, groups).sort((a, b) => (b.winRate ?? -1) - (a.winRate ?? -1));
    const skipped = votes.filter((v) => v.verdict === "skip").length;
    const out = [];
    if (arenaOneLine(cfg.title)) out.push(`# ${arenaOneLine(cfg.title)}`);
    out.push(progressLine(votes.length, total, skipped));
    out.push(
      `## ${md.stats}\n${md.rateNote}\n\n| ${md.group} | ${md.win} | ${md.loss} | ${md.tie} | ${md.bad} | ${md.rate} |\n| --- | ---: | ---: | ---: | ---: | ---: |\n` +
        stats.map((r) => `| ${cell(r.group)} | ${r.wins} | ${r.losses} | ${r.ties} | ${r.bothBad} | ${pct(r.winRate)} |`).join("\n")
    );
    out.push(
      `## ${md.reasons}\n${md.reasonsNote}\n\n` +
        stats.map((r) => `### ${cell(r.group)}\n- ${md.won}${md.colon}${tagList(r.wonTags)}\n- ${md.lost}${md.colon}${tagList(r.lostTags)}`).join("\n\n")
    );
    const commented = votes.filter((v) => v.comment.trim());
    if (commented.length) {
      out.push(
        `## ${md.comments} (${commented.length})\n` +
          commented
            .map((v) => {
              const head = `- ${cell(v.task)} · ${cell(v.left.group)} (${cell(v.left.id)}) vs ${cell(v.right.group)} (${cell(v.right.id)}) → ${verdictText(v)}`;
              return `${head}\n${quote(v.comment.trim())}`;
            })
            .join("\n")
      );
    }
    // Backticks become ` (still valid JSON) so a comment can never close the fence.
    const rows = arenaRawVotes(votes).map((v) => `  ${JSON.stringify(v)}`);
    const json = `[\n${rows.join(",\n")}\n]`.replace(/`/g, "\\u0060");
    out.push(`## ${md.raw}\n\`\`\`json\n${json}\n\`\`\``);
    return out.join("\n\n");
  }

  return {
    formatMarkdown,
    progressLine,
    stats: (votes) => arenaStats(votes, groups),
  };
}
