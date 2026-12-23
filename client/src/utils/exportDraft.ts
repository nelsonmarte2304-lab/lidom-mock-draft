import { gradeDraft } from '../../../shared/grading';
import { TOTAL_ROUNDS, getTeamCounts } from '../../../shared/rules';
import { LIDOM_TEAMS, Player, RoomState, TeamId } from '../../../shared/types';
import { TEAM_LOGO_SRC } from '../components/TeamLogo';

export function formatPlayerStatsLine(player: Player): string {
  const st = player.stats;
  if (!st) return '';
  if (player.posicion === 'P') {
    const parts: string[] = [];
    if (st.era !== undefined) parts.push(`${st.era.toFixed(2)} ERA`);
    if (st.ip !== undefined) parts.push(`${st.ip.toFixed(1)} IP`);
    if (st.so !== undefined) parts.push(`${st.so} K`);
    if (st.war !== undefined) parts.push(`${st.war.toFixed(2)} WAR`);
    return parts.join(' · ');
  }
  const parts: string[] = [];
  if (st.avg !== undefined) parts.push(`${st.avg.toFixed(3).replace(/^0/, '')} AVG`);
  if (st.hr !== undefined) parts.push(`${st.hr} HR`);
  if (st.ops !== undefined) parts.push(`${st.ops.toFixed(3).replace(/^0/, '')} OPS`);
  if (st.war !== undefined) parts.push(`${st.war.toFixed(2)} WAR`);
  return parts.join(' · ');
}

export function downloadRoomBackupJson(state: RoomState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `LIDOM-Sala-${state.code}-Respaldo.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatDraftForWhatsApp(
  state: RoomState,
  view: 'rounds' | 'teams' = 'rounds',
): string {
  const lines: string[] = [];
  lines.push('⚾ *MOCK DRAFT DE REINGRESO LIDOM 2026-2027*');
  lines.push(`Sala: \`${state.code}\` · 6 Rondas (24 Selecciones)`);
  lines.push('');

  if (view === 'rounds') {
    for (let round = 1; round <= TOTAL_ROUNDS; round++) {
      lines.push(`*Ronda ${round}*`);
      const roundPicks = state.picks
        .filter((p) => p.round === round)
        .sort((a, b) => a.pickInRound - b.pickInRound);

      for (const pick of roundPicks) {
        const team = LIDOM_TEAMS[pick.teamId];
        if (pick.passed || !pick.player) {
          lines.push(`#${pick.overallPick} ${team.id} — _Turno pasado_`);
        } else {
          const tag = pick.player.estatus === 'Importado' ? 'IMP' : 'NAT';
          lines.push(
            `#${pick.overallPick} ${team.id} — ${pick.player.nombre} (${pick.player.posicion}, ${tag} · ${pick.player.equipo_origen})`,
          );
        }
      }
      lines.push('');
    }
  } else {
    for (const slot of state.teams) {
      const team = LIDOM_TEAMS[slot.teamId];
      const counts = getTeamCounts(state.picks, slot.teamId);
      lines.push(
        `*${slot.seed}° ${team.name} (${team.id})* · NAT: ${counts.natives} | IMP: ${counts.imports}/3`,
      );
      const teamPicks = state.picks
        .filter((p) => p.teamId === slot.teamId)
        .sort((a, b) => a.round - b.round);

      for (const pick of teamPicks) {
        if (pick.passed || !pick.player) {
          lines.push(`  R${pick.round} (#${pick.overallPick}): _Turno pasado_`);
        } else {
          const tag = pick.player.estatus === 'Importado' ? 'IMP' : 'NAT';
          lines.push(
            `  R${pick.round} (#${pick.overallPick}): ${pick.player.nombre} (${pick.player.posicion}, ${tag})`,
          );
        }
      }
      lines.push('');
    }
  }

  lines.push('*Resumen Nativos / Importados:*');
  for (const slot of state.teams) {
    const counts = getTeamCounts(state.picks, slot.teamId);
    lines.push(
      `• ${LIDOM_TEAMS[slot.teamId].id}: ${counts.natives} NAT / ${counts.imports} IMP`,
    );
  }

  const rankings = gradeDraft(state);
  lines.push('');
  lines.push('🏆 *Ranking del Draft:*');
  for (const r of rankings) {
    const sign = r.totalWar >= 0 ? '+' : '';
    lines.push(
      `${r.rank}° ${LIDOM_TEAMS[r.teamId].id} — *${r.grade}* (${r.score}/100 · ${sign}${r.totalWar.toFixed(1)} WAR): ${r.verdict}`,
    );
  }

  return lines.join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 2 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawTeamEmblem(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  teamId: TeamId,
  x: number,
  y: number,
  size: number,
) {
  if (!img) {
    drawRoundedRect(ctx, x, y + 4, 6, size - 8, 3);
    ctx.fillStyle = LIDOM_TEAMS[teamId].color;
    ctx.fill();
    return;
  }

  if (teamId === 'AC') {
    const aspect =
      img.naturalWidth > 0 && img.naturalHeight > 0
        ? img.naturalWidth / img.naturalHeight
        : 1;
    const drawH = size;
    const drawW = Math.min(size, Math.round(drawH * aspect));
    const drawX = x + Math.round((size - drawW) / 2);
    ctx.drawImage(img, drawX, y, drawW, drawH);
    return;
  }

  const radius = size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + radius, y + radius, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, x, y, size, size);
  ctx.restore();
}

export async function generateDraftImageBlob(state: RoomState): Promise<Blob> {
  const [lidomLogo, ...teamLogos] = await Promise.all([
    loadImage('/logos/LIDOM.jpg'),
    ...state.teams.map((slot) => loadImage(TEAM_LOGO_SRC[slot.teamId])),
  ]);

  const width = 1600;
  const height = 1140;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo.');
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.fillText('MOCK DRAFT DE REINGRESO LIDOM · 2026-2027', 48, 66);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Sala ${state.code} · Tablero Oficial de 6 Rondas (24 Selecciones)`,
    48,
    100,
  );

  if (lidomLogo && lidomLogo.naturalWidth > 0 && lidomLogo.naturalHeight > 0) {
    const logoH = 68;
    const logoW = Math.round((lidomLogo.naturalWidth / lidomLogo.naturalHeight) * logoH);
    ctx.drawImage(lidomLogo, width - 48 - logoW, 34, logoW, logoH);
  }

  const leftMargin = 140;
  const rightMargin = 48;
  const topHeaderY = 136;
  const headerH = 64;
  const colGap = 16;
  const colW = (width - leftMargin - rightMargin - colGap * 3) / 4;
  const rowGap = 14;
  const rowH = 122;
  const gridStartY = topHeaderY + headerH + 16;

  state.teams.forEach((slot, colIdx) => {
    const team = LIDOM_TEAMS[slot.teamId];
    const x = leftMargin + colIdx * (colW + colGap);
    drawRoundedRect(ctx, x, topHeaderY, colW, headerH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = team.color;
    ctx.stroke();

    const logoImg = teamLogos[colIdx];
    drawTeamEmblem(ctx, logoImg, slot.teamId, x + 12, topHeaderY + 10, 44);

    const textOffsetX = logoImg ? x + 66 : x + 28;
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 19px Inter, system-ui, sans-serif';
    ctx.fillText(
      truncateText(ctx, `${slot.seed}° ${team.name}`, colW - (textOffsetX - x) - 10),
      textOffsetX,
      topHeaderY + 32,
    );

    const counts = getTeamCounts(state.picks, slot.teamId);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillText(`NAT: ${counts.natives}/3+  ·  IMP: ${counts.imports}/3`, textOffsetX, topHeaderY + 52);
  });

  for (let round = 1; round <= TOTAL_ROUNDS; round++) {
    const y = gridStartY + (round - 1) * (rowH + rowGap);

    ctx.fillStyle = '#475569';
    ctx.font = '700 18px Inter, system-ui, sans-serif';
    ctx.fillText(`RONDA ${round}`, 48, y + rowH / 2 + 6);

    state.teams.forEach((slot, colIdx) => {
      const x = leftMargin + colIdx * (colW + colGap);
      const pick = state.picks.find(
        (p) => p.round === round && p.teamId === slot.teamId,
      );

      drawRoundedRect(ctx, x, y, colW, rowH, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      if (!pick) return;

      ctx.fillStyle = '#F1F5F9';
      drawRoundedRect(ctx, x + 12, y + 12, 54, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(`#${pick.overallPick}`, x + 21, y + 29);

      if (pick.passed || !pick.player) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 17px Inter, system-ui, sans-serif';
        ctx.fillText('Turno pasado', x + 14, y + 72);
      } else {
        const isImp = pick.player.estatus === 'Importado';
        drawRoundedRect(ctx, x + colW - 64, y + 12, 50, 24, 6);
        ctx.fillStyle = isImp ? '#FEF3C7' : '#DCFCE7';
        ctx.fill();
        ctx.fillStyle = isImp ? '#B45309' : '#15803D';
        ctx.font = '700 12px Inter, system-ui, sans-serif';
        ctx.fillText(isImp ? 'IMP' : 'NAT', x + colW - 51, y + 28);

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 19px Inter, system-ui, sans-serif';
        const name = truncateText(ctx, pick.player.nombre, colW - 28);
        ctx.fillText(name, x + 14, y + 68);

        ctx.fillStyle = '#64748B';
        ctx.font = '500 14px Inter, system-ui, sans-serif';
        const sub = truncateText(
          ctx,
          `${pick.player.posicion} · ${pick.player.equipo_origen}`,
          colW - 28,
        );
        ctx.fillText(sub, x + 14, y + 96);
      }
    });
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillText('Generado con Mock Draft Reingreso LIDOM 2026-2027', 48, height - 26);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Error generando la imagen PNG.'));
    }, 'image/png');
  });
}

export async function generateDraftStoryBlob(
  state: RoomState,
  focusTeamId: 'ALL' | TeamId = 'ALL',
): Promise<Blob> {
  const [lidomLogo, ...teamLogos] = await Promise.all([
    loadImage('/logos/LIDOM.jpg'),
    ...state.teams.map((slot) => loadImage(TEAM_LOGO_SRC[slot.teamId])),
  ]);

  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el lienzo.');

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Top Header Card
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, width, 240);

  if (lidomLogo && lidomLogo.naturalWidth > 0 && lidomLogo.naturalHeight > 0) {
    const logoH = 88;
    const logoW = Math.round((lidomLogo.naturalWidth / lidomLogo.naturalHeight) * logoH);
    drawRoundedRect(ctx, 56, 44, logoW + 16, logoH + 16, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(lidomLogo, 64, 52, logoW, logoH);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px Inter, system-ui, sans-serif';
  ctx.fillText('MOCK DRAFT LIDOM', 210, 96);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px Inter, system-ui, sans-serif';
  ctx.fillText(`Reingreso 2026-2027 · Sala ${state.code}`, 210, 136);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText('6 Rondas Oficiales · 24 Selecciones', 210, 174);

  if (focusTeamId === 'ALL') {
    const startY = 276;
    const cardH = 376;
    const gap = 22;
    const padX = 48;
    const cardW = width - padX * 2;

    state.teams.forEach((slot, idx) => {
      const y = startY + idx * (cardH + gap);
      const team = LIDOM_TEAMS[slot.teamId];
      const counts = getTeamCounts(state.picks, slot.teamId);
      const teamPicks = state.picks
        .filter((p) => p.teamId === slot.teamId)
        .sort((a, b) => a.round - b.round);

      drawRoundedRect(ctx, padX, y, cardW, cardH, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = team.color;
      ctx.stroke();

      drawTeamEmblem(ctx, teamLogos[idx], slot.teamId, padX + 24, y + 20, 62);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 28px Inter, system-ui, sans-serif';
      ctx.fillText(`${slot.seed}° ${team.name}`, padX + 104, y + 50);

      ctx.fillStyle = '#64748B';
      ctx.font = '600 20px Inter, system-ui, sans-serif';
      ctx.fillText(
        `Nativos: ${counts.natives}/3+   ·   Importados: ${counts.imports}/3`,
        padX + 104,
        y + 80,
      );

      // 6 picks in 2 columns x 3 rows inside team card
      const innerStartY = y + 104;
      const cellW = (cardW - 64) / 2;
      const cellH = 74;
      const cellGapX = 16;
      const cellGapY = 12;

      for (let r = 0; r < TOTAL_ROUNDS; r++) {
        const col = Math.floor(r / 3);
        const row = r % 3;
        const cx = padX + 24 + col * (cellW + cellGapX);
        const cy = innerStartY + row * (cellH + cellGapY);
        const pk = teamPicks.find((p) => p.round === r + 1);

        drawRoundedRect(ctx, cx, cy, cellW, cellH, 12);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#E2E8F0';
        ctx.stroke();

        ctx.fillStyle = '#64748B';
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.fillText(`R${r + 1}`, cx + 14, cy + 30);

        if (pk && !pk.passed && pk.player) {
          const isImp = pk.player.estatus === 'Importado';
          drawRoundedRect(ctx, cx + cellW - 62, cy + 12, 50, 24, 6);
          ctx.fillStyle = isImp ? '#FEF3C7' : '#DCFCE7';
          ctx.fill();
          ctx.fillStyle = isImp ? '#B45309' : '#15803D';
          ctx.font = '700 14px Inter, system-ui, sans-serif';
          ctx.fillText(isImp ? 'IMP' : 'NAT', cx + cellW - 49, cy + 30);

          ctx.fillStyle = '#0F172A';
          ctx.font = '700 22px Inter, system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, pk.player.nombre, cellW - 84), cx + 52, cy + 32);

          ctx.fillStyle = '#64748B';
          ctx.font = '500 17px Inter, system-ui, sans-serif';
          ctx.fillText(
            truncateText(ctx, `#${pk.overallPick} · ${pk.player.posicion} · ${pk.player.equipo_origen}`, cellW - 28),
            cx + 14,
            cy + 59,
          );
        } else {
          ctx.fillStyle = '#94A3B8';
          ctx.font = '500 20px Inter, system-ui, sans-serif';
          ctx.fillText('Turno pasado', cx + 54, cy + 44);
        }
      }
    });
  } else {
    const slotIdx = state.teams.findIndex((t) => t.teamId === focusTeamId);
    const slot = state.teams[slotIdx] ?? state.teams[0];
    const team = LIDOM_TEAMS[slot.teamId];
    const logo = teamLogos[slotIdx] ?? null;
    const counts = getTeamCounts(state.picks, slot.teamId);
    const teamPicks = state.picks
      .filter((p) => p.teamId === slot.teamId)
      .sort((a, b) => a.round - b.round);

    // Team Hero Card
    drawRoundedRect(ctx, 56, 276, width - 112, 184, 26);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = team.color;
    ctx.stroke();

    drawTeamEmblem(ctx, logo, slot.teamId, 88, 308, 120);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 42px Inter, system-ui, sans-serif';
    ctx.fillText(`${slot.seed}° ${team.name}`, 236, 358);

    ctx.fillStyle = '#475569';
    ctx.font = '600 26px Inter, system-ui, sans-serif';
    ctx.fillText(
      `Nativos: ${counts.natives}/3+   ·   Importados: ${counts.imports}/3`,
      236,
      406,
    );

    const startY = 496;
    const cardH = 200;
    const gap = 22;

    for (let r = 0; r < TOTAL_ROUNDS; r++) {
      const y = startY + r * (cardH + gap);
      const pk = teamPicks.find((p) => p.round === r + 1);

      drawRoundedRect(ctx, 56, y, width - 112, cardH, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      drawRoundedRect(ctx, 84, y + 26, 130, 38, 10);
      ctx.fillStyle = '#F1F5F9';
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.font = '700 21px "JetBrains Mono", monospace';
      ctx.fillText(`RONDA ${r + 1}`, 98, y + 52);

      if (pk && !pk.passed && pk.player) {
        const isImp = pk.player.estatus === 'Importado';
        drawRoundedRect(ctx, width - 208, y + 26, 120, 38, 10);
        ctx.fillStyle = isImp ? '#FEF3C7' : '#DCFCE7';
        ctx.fill();
        ctx.fillStyle = isImp ? '#B45309' : '#15803D';
        ctx.font = '700 20px Inter, system-ui, sans-serif';
        ctx.fillText(isImp ? 'IMPORTADO' : 'NATIVO', width - 196, y + 52);

        ctx.fillStyle = '#0F172A';
        ctx.font = '800 38px Inter, system-ui, sans-serif';
        ctx.fillText(truncateText(ctx, pk.player.nombre, width - 180), 84, y + 116);

        const statsLine = formatPlayerStatsLine(pk.player);
        const subText = statsLine
          ? `Pick #${pk.overallPick} · ${pk.player.posicion} · ${pk.player.equipo_origen} · ${statsLine}`
          : `Pick #${pk.overallPick} · ${pk.player.posicion} · ${pk.player.equipo_origen}`;

        ctx.fillStyle = '#64748B';
        ctx.font = '500 22px Inter, system-ui, sans-serif';
        ctx.fillText(truncateText(ctx, subText, width - 180), 84, y + 162);
      } else {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 30px Inter, system-ui, sans-serif';
        ctx.fillText('Turno pasado', 84, y + 124);
      }
    }
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText('Mock Draft Reingreso LIDOM 2026-2027', 56, height - 34);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Error generando la historia PNG.'));
    }, 'image/png');
  });
}

async function triggerBlobDownload(blob: Blob, filename: string): Promise<void> {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadDraftImage(state: RoomState): Promise<void> {
  const blob = await generateDraftImageBlob(state);
  await triggerBlobDownload(blob, `LIDOM-Mock-Draft-${state.code}.png`);
}

export async function shareDraftImage(state: RoomState): Promise<'shared' | 'downloaded'> {
  const blob = await generateDraftImageBlob(state);
  const filename = `LIDOM-Mock-Draft-${state.code}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: 'Mock Draft Reingreso LIDOM 2026-2027',
      text: `Resultados del Mock Draft LIDOM (Sala ${state.code})`,
      files: [file],
    });
    return 'shared';
  }

  await triggerBlobDownload(blob, filename);
  return 'downloaded';
}

export async function downloadDraftStory(
  state: RoomState,
  focusTeamId: 'ALL' | TeamId = 'ALL',
): Promise<void> {
  const blob = await generateDraftStoryBlob(state, focusTeamId);
  const suffix = focusTeamId === 'ALL' ? 'Historia' : `Historia-${focusTeamId}`;
  await triggerBlobDownload(blob, `LIDOM-Mock-Draft-${state.code}-${suffix}.png`);
}

export async function shareDraftStory(
  state: RoomState,
  focusTeamId: 'ALL' | TeamId = 'ALL',
): Promise<'shared' | 'downloaded'> {
  const blob = await generateDraftStoryBlob(state, focusTeamId);
  const suffix = focusTeamId === 'ALL' ? 'Historia' : `Historia-${focusTeamId}`;
  const filename = `LIDOM-Mock-Draft-${state.code}-${suffix}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: 'Mock Draft Reingreso LIDOM 2026-2027',
      text: `Resultados del Mock Draft LIDOM (Sala ${state.code})`,
      files: [file],
    });
    return 'shared';
  }

  await triggerBlobDownload(blob, filename);
  return 'downloaded';
}
