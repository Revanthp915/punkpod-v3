import 'package:flutter/material.dart';

import '../../core/theme/app_tokens.dart';

class PunkPodMark extends StatelessWidget {
  const PunkPodMark({
    super.key,
    this.compact = false,
    this.showWordmark = true,
  });

  final bool compact;
  final bool showWordmark;

  @override
  Widget build(BuildContext context) {
    final iconSize = compact ? 32.0 : 56.0;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: iconSize,
          height: iconSize,
          decoration: BoxDecoration(
            color: PunkPodColors.lime,
            borderRadius: BorderRadius.circular(compact ? 10 : 16),
          ),
          child: Icon(
            Icons.headphones_rounded,
            color: PunkPodColors.ink,
            size: compact ? 19 : 31,
          ),
        ),
        if (showWordmark) ...[
          const SizedBox(width: 10),
          Text(
            'PunkPod',
            style: TextStyle(
              color: PunkPodColors.ink,
              fontSize: 21,
              fontWeight: FontWeight.w900,
              letterSpacing: -0.8,
            ),
          ),
        ],
      ],
    );
  }
}
