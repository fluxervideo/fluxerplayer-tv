// FluxerPlayer: de dónde salen public/loading/fluxer-*.webp: los dibujos de Android (fluxer_season_logo.dart,
// con los tiempos ajustados para que la vuelta de 4,8 s case) pintados por Flutter, 48 cuadros de 200×200.


import 'dart:io';
import 'dart:ui' as ui;
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:moonfin/fluxer/intro/fluxer_intro_painter.dart';
import 'fluxer_loading_season_tmp.dart';

const cell = 200.0, cols = 8, logo = cell / 1.5;
final edge = FluxerIntroArt.outline.computeMetrics().first;

void light(Canvas c, double turn, Color glow, Color core) {
  final from = turn * edge.length, to = from + edge.length * .08;
  final path = edge.extractPath(from, math.min(to, edge.length));
  if (to > edge.length) path.addPath(edge.extractPath(0, to - edge.length), Offset.zero);
  final p = Paint()..style = PaintingStyle.stroke..strokeCap = StrokeCap.round;
  c..drawPath(path, p..color = glow..strokeWidth = 24)..drawPath(path, p..color = core..strokeWidth = 9);
}

void main() {
  testWidgets('logos', (tester) async {
    await tester.runAsync(() async {
      for (final season in <FluxerSeasonLogo?>[null, ...FluxerSeasonLogo.values]) {
        final frames = season == null ? 24 : 48, loop = season == null ? 1.6 : 4.8;
        final rec = ui.PictureRecorder();
        final c = Canvas(rec);
        for (var f = 0; f < frames; f++) {
          final t = f * loop / frames, turn = t / 1.6 % 1;
          c..save()..translate(f % cols * cell, (f ~/ cols) * cell)..clipRect(const Rect.fromLTWH(0, 0, cell, cell))
            ..translate(cell / 2, cell / 2)..scale(logo / 470)..translate(-256, -257);
          season?.paintBack(c, t);
          c.save();
          final beat = season?.beat(t) ?? 1;
          c..translate(256, 257)..scale(beat)..translate(-256, -257);
          if (season != null) FluxerIntroArt.paintShadow(c, Colors.black);
          c.saveLayer(null, Paint()..color = Color.fromRGBO(0, 0, 0, .75 - .15 * math.cos(turn * 2 * math.pi)));
          FluxerIntroArt.paintLogo(c);
          c.restore();
          season?.paintRest(c);
          light(c, turn, season?.glow((t / 1.6 + 1e-6).floor()).withValues(alpha: .45) ?? const Color(0x592BE4FF), season?.core ?? const Color(0xFFD8FBFF));
          c.restore();
          season?.paintFront(c, t);
          c.restore();
        }
        final img = await rec.endRecording().toImage((cols * cell).toInt(), (frames ~/ cols * cell).toInt());
        final data = await img.toByteData(format: ui.ImageByteFormat.png);
        File('/tmp/claude-1000/s/018229077062/scratchpad/logos/${season?.name ?? 'normal'}.png').writeAsBytesSync(data!.buffer.asUint8List());
      }
    });
  });
}
