import { LOGICAL_WIDTH } from '../../core/canvas';
import {
  GROUND_Y,
  NET_X,
  stepBallPhysics,
  type BallState,
  type BeachPlayer,
  type PhysicsOptions
} from './physics';

export interface AiCommand {
  moveDir: -1 | 0 | 1;
  jump: boolean;
  smash: boolean;
  dash: boolean;
  parry: boolean;
}

export class BeachAdaptiveAI {
  private reactionTimer = 0;
  private predictedLandingX = 720;
  private targetOffset = 0;
  private playerDepthSamples: number[] = [];

  recordPlayerHitZone(ballX: number): void {
    // Track where player tends to aim their shots on the AI side
    this.playerDepthSamples.push(ballX);
    if (this.playerDepthSamples.length > 6) this.playerDepthSamples.shift();
  }

  private getAdaptiveAnchorX(): number {
    if (this.playerDepthSamples.length === 0) return 720;
    const avg =
      this.playerDepthSamples.reduce((a, b) => a + b, 0) / this.playerDepthSamples.length;
    return Math.max(580, Math.min(860, avg));
  }

  decide(
    ai: BeachPlayer,
    ball: BallState,
    opts: PhysicsOptions,
    difficulty: number, // 1..6
    dt: number
  ): AiCommand {
    this.reactionTimer -= dt;
    const reactionInterval = Math.max(0.05, 0.19 - difficulty * 0.02);

    if (this.reactionTimer <= 0) {
      this.reactionTimer = reactionInterval;
      this.predictedLandingX = predictLandingOnRight(ball, opts);
      const noiseRange = Math.max(6, 38 - difficulty * 5);
      this.targetOffset = (Math.random() * 2 - 1) * noiseRange;
    }

    const ballOnRight = ball.x >= NET_X - 24;
    const targetX = ballOnRight
      ? Math.max(NET_X + 36, Math.min(LOGICAL_WIDTH - 36, this.predictedLandingX + this.targetOffset))
      : this.getAdaptiveAnchorX();

    const dx = targetX - ai.x;
    const moveDir: -1 | 0 | 1 = Math.abs(dx) < 12 ? 0 : dx > 0 ? 1 : -1;

    const distToBall = Math.hypot(ball.x - ai.x, ball.y - (ai.y - 30));
    const shouldJump =
      ai.grounded &&
      ballOnRight &&
      Math.abs(ball.x - ai.x) < 95 &&
      ball.y < GROUND_Y - 85 &&
      ball.y > 160 &&
      ball.vy > -180;

    const shouldSmash =
      !ai.grounded &&
      ballOnRight &&
      distToBall < 74 &&
      ball.x > NET_X + 30 &&
      difficulty >= 2;

    const shouldDash =
      ai.grounded &&
      ai.dashCooldown <= 0 &&
      ballOnRight &&
      Math.abs(dx) > 155 &&
      ball.y > 300 &&
      difficulty >= 3;

    const shouldParry =
      ball.isSmashed &&
      ballOnRight &&
      distToBall < 76 &&
      ai.parryFrames <= 0 &&
      difficulty >= 4;

    return {
      moveDir,
      jump: shouldJump,
      smash: shouldSmash,
      dash: shouldDash,
      parry: shouldParry
    };
  }
}

function predictLandingOnRight(ball: BallState, opts: PhysicsOptions): number {
  const sim: BallState = { ...ball };
  for (let i = 0; i < 90; i++) {
    const ev = stepBallPhysics(sim, 1 / 60, opts);
    if (ev.type === 'ground') break;
    if (sim.y >= GROUND_Y - 95 && sim.x >= NET_X) {
      return sim.x;
    }
  }
  return sim.x >= NET_X ? sim.x : 720;
}
