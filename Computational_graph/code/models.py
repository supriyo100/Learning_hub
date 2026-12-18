"""Models shared by Parts 5-9. Small enough to run on CPU in seconds."""
import math
import torch
import torch.nn as nn
import torch.nn.functional as F


class ConvBlock(nn.Module):
    """(B, L, D) -> depthwise-separable Conv1d over the sequence + residual."""
    def __init__(self, d, k=5):
        super().__init__()
        self.norm = nn.LayerNorm(d)
        self.dw = nn.Conv1d(d, d, k, padding=k // 2, groups=d)
        self.pw = nn.Conv1d(d, d, 1)

    def forward(self, x):
        h = self.norm(x).transpose(1, 2)          # (B, D, L) for Conv1d
        h = self.pw(F.gelu(self.dw(h))).transpose(1, 2)
        return x + h                               # residual


class FeedForward(nn.Module):
    def __init__(self, d, mult=4):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(d, mult * d), nn.GELU(), nn.Linear(mult * d, d))

    def forward(self, x):
        return self.net(x)


class SelfAttentionBlock(nn.Module):
    """Pre-LN Transformer block: x + MHA(LN x), then x + FFN(LN x)."""
    def __init__(self, d, heads):
        super().__init__()
        self.ln1, self.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        self.attn = nn.MultiheadAttention(d, heads, batch_first=True)
        self.ffn = FeedForward(d)

    def forward(self, x):
        h = self.ln1(x)
        x = x + self.attn(h, h, h, need_weights=False)[0]
        return x + self.ffn(self.ln2(x))


class CrossAttentionBlock(nn.Module):
    """Queries from the token stream, keys/values from the context branch."""
    def __init__(self, d, heads):
        super().__init__()
        self.ln_q, self.ln_kv = nn.LayerNorm(d), nn.LayerNorm(d)
        self.attn = nn.MultiheadAttention(d, heads, batch_first=True)

    def forward(self, x, ctx):
        return x + self.attn(self.ln_q(x), self.ln_kv(ctx), self.ln_kv(ctx), need_weights=False)[0]


class HybridNet(nn.Module):
    """tokens (B,L) ─ embed ─ conv ─ 2x self-attn ─ cross-attn(ctx) ─ norm ─ head   (main loss)
                                  └──────────────── aux_head                       (aux loss)
       ctx (B,M,F) ─ ctx_encoder ─────────────────┘
    """
    def __init__(self, vocab=1000, d=64, heads=4, n_classes=10, ctx_feat=16):
        super().__init__()
        self.embed = nn.Embedding(vocab, d)
        self.pos = nn.Parameter(torch.zeros(1, 512, d))
        self.conv = ConvBlock(d)
        self.blocks = nn.Sequential(SelfAttentionBlock(d, heads), SelfAttentionBlock(d, heads))
        self.ctx_encoder = nn.Sequential(nn.Linear(ctx_feat, d), nn.GELU(), nn.Linear(d, d))
        self.cross = CrossAttentionBlock(d, heads)
        self.norm = nn.LayerNorm(d)
        self.head = nn.Linear(d, n_classes)
        self.aux_head = nn.Linear(d, n_classes)

    def forward(self, tokens, ctx):
        x = self.embed(tokens) + self.pos[:, : tokens.shape[1]]
        x = self.conv(x)
        aux_logits = self.aux_head(x.mean(1))          # deep supervision branch
        x = self.blocks(x)
        x = self.cross(x, self.ctx_encoder(ctx))
        return self.head(self.norm(x).mean(1)), aux_logits


def hybrid_batch(B=8, L=32, M=6, vocab=1000, ctx_feat=16, n_classes=10, seed=0):
    g = torch.Generator().manual_seed(seed)
    return (torch.randint(0, vocab, (B, L), generator=g), torch.randn(B, M, ctx_feat, generator=g),
            torch.randint(0, n_classes, (B,), generator=g))


# ---------------- Part 7: the two architectures under comparison ----------------
class ArchA(nn.Module):
    """CNN -> ReLU -> Linear"""
    def __init__(self, c=16, n_classes=4, n_tok=64):
        super().__init__()
        self.cnn = nn.Sequential(nn.Conv2d(1, c, 3, padding=1), nn.ReLU(), nn.Conv2d(c, c, 3, stride=2, padding=1))
        self.act = nn.ReLU()
        self.fc = nn.Linear(c * n_tok, n_classes)

    def forward(self, x):
        h = self.act(self.cnn(x))                   # (B, C, 8, 8)
        return self.fc(h.flatten(1))                # flatten keeps WHERE features are


class ArchB(nn.Module):
    """CNN -> Attention -> Residual -> Linear (tokens = spatial positions)"""
    def __init__(self, c=16, n_classes=4, heads=4, n_tok=64):
        super().__init__()
        self.cnn = nn.Sequential(nn.Conv2d(1, c, 3, padding=1), nn.ReLU(), nn.Conv2d(c, c, 3, stride=2, padding=1))
        self.pos = nn.Parameter(torch.zeros(1, n_tok, c))   # attention is permutation-equivariant without it
        self.ln = nn.LayerNorm(c)
        self.attn = nn.MultiheadAttention(c, heads, batch_first=True)
        self.fc = nn.Linear(c * n_tok, n_classes)

    def forward(self, x):
        h = self.cnn(x).flatten(2).transpose(1, 2) + self.pos   # (B, N=64, C)
        q = self.ln(h)
        h = h + self.attn(q, q, q, need_weights=False)[0]       # residual
        return self.fc(h.flatten(1))


def quadrant_task(n, size=16, seed=0, noise=0.5, amps=(1.0, 0.75)):
    """Synthetic 4-class images: the class is the quadrant that holds a bright blob,
    plus a distractor blob of lower intensity elsewhere (needs global comparison)."""
    g = torch.Generator().manual_seed(seed)
    x = noise * torch.randn(n, 1, size, size, generator=g)
    y = torch.randint(0, 4, (n,), generator=g)
    h = size // 2
    for i in range(n):
        for q, amp in ((int(y[i]), amps[0]), (int(torch.randint(0, 4, (1,), generator=g)), amps[1])):
            r0, c0 = (q // 2) * h, (q % 2) * h
            r, c = r0 + int(torch.randint(1, h - 3, (1,), generator=g)), c0 + int(torch.randint(1, h - 3, (1,), generator=g))
            x[i, 0, r:r + 3, c:c + 3] += amp
    return x, y


def n_params(m):
    return sum(p.numel() for p in m.parameters())
