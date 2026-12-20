package space.voidbrowser

import android.content.Context
import android.graphics.*
import android.graphics.drawable.Drawable
import kotlin.math.min

/**
 * Crisp geometric vector Drawables (Canvas-drawn — zero emoji icons, sharp at all DPIs),
 * brand logo badges for all 11 mobile profiles, Opera GX chamfered shapes,
 * and atmospheric profile backdrops.
 */
object VoidProfileIcons {
    fun icon(name: String, color: Int, sizePx: Int = 64, badgeText: String = ""): Drawable =
        object : Drawable() {
            private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                this.color = color
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeJoin = Paint.Join.ROUND
            }
            private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                this.color = color
                style = Paint.Style.FILL
                textAlign = Paint.Align.CENTER
            }

            override fun getIntrinsicWidth(): Int = sizePx
            override fun getIntrinsicHeight(): Int = sizePx

            override fun draw(c: Canvas) {
                val w = bounds.width().toFloat().coerceAtLeast(1f)
                val h = bounds.height().toFloat().coerceAtLeast(1f)
                val s = min(w, h)
                val cx = bounds.left + w / 2f
                val cy = bounds.top + h / 2f
                val u = s / 24f
                p.strokeWidth = (1.9f * u).coerceAtLeast(1.5f)
                fill.color = p.color

                when (name) {
                    "back" -> {
                        val path = Path().apply {
                            moveTo(cx + 3f * u, cy - 6.5f * u)
                            lineTo(cx - 3.5f * u, cy)
                            lineTo(cx + 3f * u, cy + 6.5f * u)
                        }
                        c.drawPath(path, p)
                    }
                    "forward" -> {
                        val path = Path().apply {
                            moveTo(cx - 3f * u, cy - 6.5f * u)
                            lineTo(cx + 3.5f * u, cy)
                            lineTo(cx - 3f * u, cy + 6.5f * u)
                        }
                        c.drawPath(path, p)
                    }
                    "reload" -> {
                        val r = 6.5f * u
                        c.drawArc(RectF(cx - r, cy - r, cx + r, cy + r), -40f, 290f, false, p)
                        val tip = Path().apply {
                            moveTo(cx + 2.5f * u, cy - 6.2f * u)
                            lineTo(cx + 6.8f * u, cy - 4.2f * u)
                            lineTo(cx + 5.2f * u, cy - 8.5f * u)
                        }
                        c.drawPath(tip, p)
                    }
                    "search" -> {
                        c.drawCircle(cx - 1.5f * u, cy - 1.5f * u, 5.5f * u, p)
                        c.drawLine(cx + 2.6f * u, cy + 2.6f * u, cx + 7f * u, cy + 7f * u, p)
                    }
                    "share" -> {
                        val box = Path().apply {
                            moveTo(cx - 5.5f * u, cy + 0.5f * u)
                            lineTo(cx - 5.5f * u, cy + 6.5f * u)
                            lineTo(cx + 5.5f * u, cy + 6.5f * u)
                            lineTo(cx + 5.5f * u, cy + 0.5f * u)
                        }
                        c.drawPath(box, p)
                        c.drawLine(cx, cy + 2.5f * u, cx, cy - 7f * u, p)
                        val arrow = Path().apply {
                            moveTo(cx - 3.5f * u, cy - 3.5f * u)
                            lineTo(cx, cy - 7f * u)
                            lineTo(cx + 3.5f * u, cy - 3.5f * u)
                        }
                        c.drawPath(arrow, p)
                    }
                    "tabs_box" -> {
                        val r = 6.2f * u
                        c.drawRoundRect(RectF(cx - r, cy - r, cx + r, cy + r), 2.5f * u, 2.5f * u, p)
                        if (badgeText.isNotEmpty()) {
                            fill.textSize = (if (badgeText.length > 1) 8.2f else 9.8f) * u
                            fill.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                            val ty = cy - (fill.descent() + fill.ascent()) / 2f
                            c.drawText(badgeText.take(2), cx, ty, fill)
                        }
                    }
                    "tabs_stack" -> {
                        c.drawRoundRect(RectF(cx - 6.5f * u, cy - 3.5f * u, cx + 2.5f * u, cy + 6.5f * u), 2f * u, 2f * u, p)
                        val top = Path().apply {
                            moveTo(cx - 2.5f * u, cy - 3.8f * u)
                            lineTo(cx - 2.5f * u, cy - 6.5f * u)
                            lineTo(cx + 6.5f * u, cy - 6.5f * u)
                            lineTo(cx + 6.5f * u, cy + 2.5f * u)
                            lineTo(cx + 3f * u, cy + 2.5f * u)
                        }
                        c.drawPath(top, p)
                    }
                    "menu_dots_h" -> {
                        c.drawCircle(cx - 6f * u, cy, 1.5f * u, fill)
                        c.drawCircle(cx, cy, 1.5f * u, fill)
                        c.drawCircle(cx + 6f * u, cy, 1.5f * u, fill)
                    }
                    "menu_dots_v" -> {
                        c.drawCircle(cx, cy - 5.8f * u, 1.5f * u, fill)
                        c.drawCircle(cx, cy, 1.5f * u, fill)
                        c.drawCircle(cx, cy + 5.8f * u, 1.5f * u, fill)
                    }
                    "menu_bars" -> {
                        c.drawLine(cx - 6.5f * u, cy - 4.8f * u, cx + 6.5f * u, cy - 4.8f * u, p)
                        c.drawLine(cx - 6.5f * u, cy, cx + 6.5f * u, cy, p)
                        c.drawLine(cx - 6.5f * u, cy + 4.8f * u, cx + 6.5f * u, cy + 4.8f * u, p)
                    }
                    "shield" -> {
                        val sp = Path().apply {
                            moveTo(cx, cy - 7.5f * u)
                            lineTo(cx + 6.2f * u, cy - 4.8f * u)
                            lineTo(cx + 6.2f * u, cy + 0.5f * u)
                            quadTo(cx + 5.5f * u, cy + 5.5f * u, cx, cy + 7.8f * u)
                            quadTo(cx - 5.5f * u, cy + 5.5f * u, cx - 6.2f * u, cy + 0.5f * u)
                            lineTo(cx - 6.2f * u, cy - 4.8f * u)
                            close()
                        }
                        c.drawPath(sp, p)
                    }
                    "mask" -> {
                        c.drawOval(RectF(cx - 7.5f * u, cy - 4f * u, cx + 7.5f * u, cy + 4.5f * u), p)
                        c.drawCircle(cx - 3f * u, cy + 0.2f * u, 1.6f * u, fill)
                        c.drawCircle(cx + 3f * u, cy + 0.2f * u, 1.6f * u, fill)
                    }
                    "bookmark" -> {
                        val bp = Path().apply {
                            moveTo(cx - 5f * u, cy - 7f * u)
                            lineTo(cx + 5f * u, cy - 7f * u)
                            lineTo(cx + 5f * u, cy + 7f * u)
                            lineTo(cx, cy + 3.2f * u)
                            lineTo(cx - 5f * u, cy + 7f * u)
                            close()
                        }
                        c.drawPath(bp, p)
                    }
                    "book" -> {
                        c.drawRoundRect(RectF(cx - 7.5f * u, cy - 5.5f * u, cx, cy + 5.5f * u), 1.5f * u, 1.5f * u, p)
                        c.drawRoundRect(RectF(cx, cy - 5.5f * u, cx + 7.5f * u, cy + 5.5f * u), 1.5f * u, 1.5f * u, p)
                    }
                    "history" -> {
                        c.drawCircle(cx, cy, 6.8f * u, p)
                        c.drawLine(cx, cy - 3.8f * u, cx, cy + 0.3f * u, p)
                        c.drawLine(cx, cy + 0.3f * u, cx + 3.2f * u, cy + 2.2f * u, p)
                    }
                    "download" -> {
                        c.drawLine(cx, cy - 6.8f * u, cx, cy + 3f * u, p)
                        val arr = Path().apply {
                            moveTo(cx - 3.8f * u, cy - 0.5f * u)
                            lineTo(cx, cy + 3.5f * u)
                            lineTo(cx + 3.8f * u, cy - 0.5f * u)
                        }
                        c.drawPath(arr, p)
                        c.drawLine(cx - 6f * u, cy + 6.8f * u, cx + 6f * u, cy + 6.8f * u, p)
                    }
                    "plus" -> {
                        c.drawLine(cx, cy - 6.5f * u, cx, cy + 6.5f * u, p)
                        c.drawLine(cx - 6.5f * u, cy, cx + 6.5f * u, cy, p)
                    }
                    "close" -> {
                        c.drawLine(cx - 5f * u, cy - 5f * u, cx + 5f * u, cy + 5f * u, p)
                        c.drawLine(cx + 5f * u, cy - 5f * u, cx - 5f * u, cy + 5f * u, p)
                    }
                    "lock" -> {
                        c.drawRoundRect(RectF(cx - 5f * u, cy - 1f * u, cx + 5f * u, cy + 6.5f * u), 1.8f * u, 1.8f * u, p)
                        c.drawArc(RectF(cx - 3.2f * u, cy - 6.5f * u, cx + 3.2f * u, cy + 1f * u), 180f, 180f, false, p)
                    }
                    "mic" -> {
                        c.drawRoundRect(RectF(cx - 2.6f * u, cy - 7f * u, cx + 2.6f * u, cy + 1.5f * u), 2.6f * u, 2.6f * u, p)
                        c.drawArc(RectF(cx - 5.2f * u, cy - 3.5f * u, cx + 5.2f * u, cy + 4.5f * u), 0f, 180f, false, p)
                        c.drawLine(cx, cy + 4.5f * u, cx, cy + 7.2f * u, p)
                    }
                    "panel" -> {
                        c.drawRoundRect(RectF(cx - 7f * u, cy - 6f * u, cx + 7f * u, cy + 6f * u), 2f * u, 2f * u, p)
                        c.drawLine(cx - 2.2f * u, cy - 6f * u, cx - 2.2f * u, cy + 6f * u, p)
                    }
                    "spark" -> {
                        val sp = Path().apply {
                            moveTo(cx, cy - 7.5f * u)
                            quadTo(cx + 1.2f * u, cy - 1.2f * u, cx + 7.5f * u, cy)
                            quadTo(cx + 1.2f * u, cy + 1.2f * u, cx, cy + 7.5f * u)
                            quadTo(cx - 1.2f * u, cy + 1.2f * u, cx - 7.5f * u, cy)
                            quadTo(cx - 1.2f * u, cy - 1.2f * u, cx, cy - 7.5f * u)
                            close()
                        }
                        c.drawPath(sp, p)
                    }
                    "settings" -> {
                        c.drawCircle(cx, cy, 3f * u, p)
                        c.drawCircle(cx, cy, 6.2f * u, p)
                    }
                    "grid" -> {
                        val g = 2.6f * u
                        val o = 3.6f * u
                        c.drawRoundRect(RectF(cx - o - g, cy - o - g, cx - o + g, cy - o + g), 1f * u, 1f * u, p)
                        c.drawRoundRect(RectF(cx + o - g, cy - o - g, cx + o + g, cy - o + g), 1f * u, 1f * u, p)
                        c.drawRoundRect(RectF(cx - o - g, cy + o - g, cx - o + g, cy + o + g), 1f * u, 1f * u, p)
                        c.drawRoundRect(RectF(cx + o - g, cy + o - g, cx + o + g, cy + o + g), 1f * u, 1f * u, p)
                    }
                    "extension" -> {
                        c.drawRoundRect(RectF(cx - 6f * u, cy - 5f * u, cx + 6f * u, cy + 6f * u), 2f * u, 2f * u, p)
                        c.drawCircle(cx, cy - 5f * u, 2.2f * u, fill)
                    }
                    "triangle" -> {
                        val tp = Path().apply {
                            moveTo(cx, cy - 6.5f * u)
                            lineTo(cx + 6.5f * u, cy + 5.5f * u)
                            lineTo(cx - 6.5f * u, cy + 5.5f * u)
                            close()
                        }
                        c.drawPath(tp, p)
                    }
                }
            }

            override fun setAlpha(alpha: Int) { p.alpha = alpha; fill.alpha = alpha }
            override fun setColorFilter(cf: ColorFilter?) { p.colorFilter = cf; fill.colorFilter = cf }
            @Deprecated("Deprecated in Java")
            override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
        }

    /** Crisp vector brand logo mark for each of the 11 browsers. */
    fun brandBadge(id: MobileProfileId, sizePx: Int = 96): Drawable = object : Drawable() {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun getIntrinsicWidth(): Int = sizePx
        override fun getIntrinsicHeight(): Int = sizePx
        override fun draw(c: Canvas) {
            val w = bounds.width().toFloat().coerceAtLeast(1f)
            val h = bounds.height().toFloat().coerceAtLeast(1f)
            val s = min(w, h)
            val cx = bounds.left + w / 2f
            val cy = bounds.top + h / 2f
            val r = s * 0.44f

            when (id) {
                MobileProfileId.CHROME -> {
                    val oval = RectF(cx - r, cy - r, cx + r, cy + r)
                    p.style = Paint.Style.FILL
                    p.color = Color.parseColor("#EA4335"); c.drawArc(oval, -150f, 120f, true, p)
                    p.color = Color.parseColor("#FBBC05"); c.drawArc(oval, -30f, 120f, true, p)
                    p.color = Color.parseColor("#34A853"); c.drawArc(oval, 90f, 120f, true, p)
                    p.color = Color.WHITE; c.drawCircle(cx, cy, r * 0.48f, p)
                    p.color = Color.parseColor("#1A73E8"); c.drawCircle(cx, cy, r * 0.36f, p)
                }
                MobileProfileId.FIREFOX -> {
                    p.shader = LinearGradient(cx - r, cy + r, cx + r, cy - r,
                        intArrayOf(Color.parseColor("#7542E5"), Color.parseColor("#FF4F5E"), Color.parseColor("#FFCC00")),
                        null, Shader.TileMode.CLAMP)
                    c.drawCircle(cx, cy, r, p)
                    p.shader = null
                    p.color = Color.parseColor("#3A1A78")
                    c.drawCircle(cx + r * 0.08f, cy + r * 0.05f, r * 0.38f, p)
                    p.color = Color.parseColor("#FF9400")
                    c.drawCircle(cx + r * 0.25f, cy - r * 0.3f, r * 0.2f, p)
                }
                MobileProfileId.EDGE -> {
                    p.shader = LinearGradient(cx - r, cy - r, cx + r, cy + r,
                        intArrayOf(Color.parseColor("#0C59A4"), Color.parseColor("#00A4EF"), Color.parseColor("#57E2C2")),
                        null, Shader.TileMode.CLAMP)
                    c.drawCircle(cx, cy, r, p)
                    p.shader = null
                    p.color = Color.parseColor("#0B2A52")
                    c.drawCircle(cx + r * 0.14f, cy + r * 0.14f, r * 0.36f, p)
                }
                MobileProfileId.SAFARI -> {
                    p.color = Color.parseColor("#007AFF")
                    c.drawCircle(cx, cy, r, p)
                    p.color = Color.WHITE; p.style = Paint.Style.STROKE; p.strokeWidth = s * 0.04f
                    c.drawCircle(cx, cy, r * 0.84f, p)
                    p.style = Paint.Style.FILL
                    val north = Path().apply {
                        moveTo(cx + r * 0.42f, cy - r * 0.42f)
                        lineTo(cx - r * 0.1f, cy - r * 0.1f)
                        lineTo(cx + r * 0.1f, cy + r * 0.1f)
                        close()
                    }
                    p.color = Color.parseColor("#FF3B30"); c.drawPath(north, p)
                    val south = Path().apply {
                        moveTo(cx - r * 0.42f, cy + r * 0.42f)
                        lineTo(cx - r * 0.1f, cy - r * 0.1f)
                        lineTo(cx + r * 0.1f, cy + r * 0.1f)
                        close()
                    }
                    p.color = Color.WHITE; c.drawPath(south, p)
                }
                MobileProfileId.OPERA -> {
                    p.color = Color.parseColor("#FF1B2D"); p.style = Paint.Style.FILL
                    c.drawCircle(cx, cy, r, p)
                    p.color = Color.WHITE
                    c.drawOval(RectF(cx - r * 0.42f, cy - r * 0.65f, cx + r * 0.42f, cy + r * 0.65f), p)
                }
                MobileProfileId.OPERA_GX -> {
                    p.style = Paint.Style.STROKE; p.strokeWidth = r * 0.28f
                    p.color = Color.parseColor("#FA1E4E")
                    c.drawCircle(cx, cy, r * 0.72f, p)
                    p.strokeWidth = r * 0.12f; p.color = Color.parseColor("#FF6B8B")
                    c.drawOval(RectF(cx - r * 0.42f, cy - r * 0.72f, cx + r * 0.42f, cy + r * 0.72f), p)
                    p.style = Paint.Style.FILL
                }
                MobileProfileId.BRAVE -> {
                    val shield = Path().apply {
                        moveTo(cx, cy - r)
                        lineTo(cx + r * 0.85f, cy - r * 0.55f)
                        lineTo(cx + r * 0.68f, cy + r * 0.38f)
                        lineTo(cx, cy + r)
                        lineTo(cx - r * 0.68f, cy + r * 0.38f)
                        lineTo(cx - r * 0.85f, cy - r * 0.55f)
                        close()
                    }
                    p.style = Paint.Style.FILL; p.color = Color.parseColor("#FB542B")
                    c.drawPath(shield, p)
                    p.color = Color.WHITE
                    val face = Path().apply {
                        moveTo(cx, cy - r * 0.48f)
                        lineTo(cx + r * 0.4f, cy - r * 0.12f)
                        lineTo(cx, cy + r * 0.55f)
                        lineTo(cx - r * 0.4f, cy - r * 0.12f)
                        close()
                    }
                    c.drawPath(face, p)
                }
                MobileProfileId.VIVALDI -> {
                    p.style = Paint.Style.FILL; p.color = Color.parseColor("#EF3939")
                    c.drawRoundRect(RectF(cx - r, cy - r, cx + r, cy + r), r * 0.42f, r * 0.42f, p)
                    p.color = Color.WHITE; p.style = Paint.Style.STROKE; p.strokeWidth = r * 0.24f; p.strokeCap = Paint.Cap.ROUND
                    val v = Path().apply {
                        moveTo(cx - r * 0.42f, cy - r * 0.35f)
                        lineTo(cx, cy + r * 0.48f)
                        lineTo(cx + r * 0.42f, cy - r * 0.35f)
                    }
                    c.drawPath(v, p)
                    p.style = Paint.Style.FILL
                }
                MobileProfileId.ARC -> {
                    p.shader = LinearGradient(cx - r, cy + r, cx + r, cy - r,
                        intArrayOf(Color.parseColor("#F7A8B8"), Color.parseColor("#8E9AFF")), null, Shader.TileMode.CLAMP)
                    c.drawCircle(cx, cy, r, p); p.shader = null
                    p.color = Color.WHITE; p.style = Paint.Style.STROKE; p.strokeWidth = r * 0.2f; p.strokeCap = Paint.Cap.ROUND
                    c.drawArc(RectF(cx - r * 0.55f, cy - r * 0.45f, cx + r * 0.55f, cy + r * 0.7f), 200f, 140f, false, p)
                    p.style = Paint.Style.FILL
                }
                MobileProfileId.ZEN -> {
                    p.style = Paint.Style.FILL; p.color = Color.parseColor("#18181C")
                    c.drawCircle(cx, cy, r, p)
                    p.style = Paint.Style.STROKE; p.strokeWidth = r * 0.14f; p.color = Color.parseColor("#F5F5F7")
                    c.drawCircle(cx, cy, r * 0.72f, p)
                    p.strokeWidth = r * 0.1f; p.color = Color.parseColor("#E85D4A")
                    c.drawCircle(cx, cy, r * 0.4f, p)
                    p.style = Paint.Style.FILL
                }
                MobileProfileId.VOID -> {
                    p.style = Paint.Style.FILL; p.color = Color.parseColor("#0B0B0E")
                    c.drawCircle(cx, cy, r, p)
                    p.color = Color.parseColor("#F5F5F7")
                    val v = Path().apply {
                        moveTo(cx - r * 0.52f, cy - r * 0.34f)
                        lineTo(cx - r * 0.22f, cy - r * 0.34f)
                        lineTo(cx, cy + r * 0.32f)
                        lineTo(cx + r * 0.22f, cy - r * 0.34f)
                        lineTo(cx + r * 0.52f, cy - r * 0.34f)
                        lineTo(cx + r * 0.11f, cy + r * 0.52f)
                        lineTo(cx - r * 0.11f, cy + r * 0.52f)
                        close()
                    }
                    c.drawPath(v, p)
                }
            }
        }
        override fun setAlpha(alpha: Int) { p.alpha = alpha }
        override fun setColorFilter(cf: ColorFilter?) { p.colorFilter = cf }
        @Deprecated("Deprecated in Java")
        override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
    }

    /** Opera GX signature chamfered polygon background (clipped top-right corner). */
    fun chamferedBox(ctx: Context, fillColor: Int, strokeColor: Int = 0, cutDp: Int = 8, bottomAccent: Int = 0): Drawable =
        object : Drawable() {
            private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fillColor; style = Paint.Style.FILL }
            private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = strokeColor; style = Paint.Style.STROKE; strokeWidth = VoidTheme.dp(ctx, 1).coerceAtLeast(1).toFloat() }
            private val accent = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = bottomAccent; style = Paint.Style.STROKE; strokeWidth = VoidTheme.dp(ctx, 2).toFloat() }
            private val cut = VoidTheme.dp(ctx, cutDp).toFloat()
            override fun draw(c: Canvas) {
                val l = bounds.left.toFloat() + 1f
                val t = bounds.top.toFloat() + 1f
                val r = bounds.right.toFloat() - 1f
                val b = bounds.bottom.toFloat() - 1f
                val path = Path().apply {
                    moveTo(l, t)
                    lineTo(r - cut, t)
                    lineTo(r, t + cut)
                    lineTo(r, b)
                    lineTo(l + cut * 0.6f, b)
                    lineTo(l, b - cut * 0.6f)
                    close()
                }
                c.drawPath(path, fill)
                if (strokeColor != 0) c.drawPath(path, stroke)
                if (bottomAccent != 0) c.drawLine(l + cut * 0.6f, b, r, b, accent)
            }
            override fun setAlpha(alpha: Int) { fill.alpha = alpha; stroke.alpha = alpha }
            override fun setColorFilter(cf: ColorFilter?) { fill.colorFilter = cf; stroke.colorFilter = cf }
            @Deprecated("Deprecated in Java")
            override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
        }

    /** Atmospheric wallpaper Drawables matching the uploaded browser references. */
    fun profileBackdrop(id: MobileProfileId, dark: Boolean): Drawable = object : Drawable() {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun draw(c: Canvas) {
            val w = bounds.width().toFloat().coerceAtLeast(1f)
            val h = bounds.height().toFloat().coerceAtLeast(1f)
            when (id) {
                MobileProfileId.FIREFOX -> {
                    // Curved lavender-violet wave wallpaper (matches uploaded Firefox ref!)
                    p.shader = LinearGradient(0f, 0f, w, h,
                        if (dark) intArrayOf(Color.parseColor("#2A1D4D"), Color.parseColor("#1D1930"), Color.parseColor("#14121B"))
                        else intArrayOf(Color.parseColor("#DDD0FF"), Color.parseColor("#ECCCF5"), Color.parseColor("#F7D8EC")),
                        null, Shader.TileMode.CLAMP)
                    c.drawRect(bounds, p); p.shader = null
                    val w1 = Path().apply {
                        moveTo(0f, h * 0.28f)
                        cubicTo(w * 0.35f, h * 0.14f, w * 0.65f, h * 0.42f, w, h * 0.24f)
                        lineTo(w, h); lineTo(0f, h); close()
                    }
                    p.color = if (dark) 0x337542E5 else 0x558F5EFF
                    c.drawPath(w1, p)
                    val w2 = Path().apply {
                        moveTo(0f, h * 0.56f)
                        cubicTo(w * 0.4f, h * 0.36f, w * 0.62f, h * 0.72f, w, h * 0.48f)
                        lineTo(w, h); lineTo(0f, h); close()
                    }
                    p.color = if (dark) 0x44A05CF0 else 0x44C89BFF
                    c.drawPath(w2, p)
                }
                MobileProfileId.OPERA -> {
                    // Soft pastel lavender-pink-blue blurred hero (matches uploaded Opera ref!)
                    p.shader = LinearGradient(0f, 0f, w, h * 0.65f,
                        if (dark) intArrayOf(Color.parseColor("#27213B"), Color.parseColor("#1A1C26"), Color.parseColor("#12131A"))
                        else intArrayOf(Color.parseColor("#E3DCF8"), Color.parseColor("#DFECFA"), Color.parseColor("#F8F6FB")),
                        null, Shader.TileMode.CLAMP)
                    c.drawRect(bounds, p); p.shader = null
                    p.color = if (dark) 0x22B47BFF else 0x55D9C4FA
                    c.drawCircle(w * 0.85f, h * 0.16f, w * 0.42f, p)
                    p.color = if (dark) 0x2255A6FF else 0x44BAD8FF
                    c.drawCircle(w * 0.1f, h * 0.28f, w * 0.38f, p)
                }
                MobileProfileId.OPERA_GX -> {
                    // Pitch-black + crimson diagonal geometric shards (matches uploaded Opera GX ref!)
                    p.shader = LinearGradient(0f, 0f, w, h,
                        intArrayOf(Color.parseColor("#1A050D"), Color.parseColor("#0A060B"), Color.parseColor("#240610")),
                        null, Shader.TileMode.CLAMP)
                    c.drawRect(bounds, p); p.shader = null
                    val shard1 = Path().apply {
                        moveTo(w * 0.48f, 0f); lineTo(w * 0.92f, 0f)
                        lineTo(w * 0.55f, h * 0.52f); lineTo(w * 0.28f, h * 0.38f); close()
                    }
                    p.color = 0x2EFA1E4E; c.drawPath(shard1, p)
                    val shard2 = Path().apply {
                        moveTo(w * 0.1f, h * 0.15f); lineTo(w * 0.35f, 0f)
                        lineTo(w * 0.6f, h * 0.72f); lineTo(w * 0.3f, h * 0.75f); close()
                    }
                    p.color = 0x1EFA1E4E; c.drawPath(shard2, p)
                }
                MobileProfileId.EDGE -> {
                    p.shader = LinearGradient(0f, 0f, 0f, h,
                        if (dark) intArrayOf(Color.parseColor("#0E2942"), Color.parseColor("#161D24"), Color.parseColor("#11151A"))
                        else intArrayOf(Color.parseColor("#CFE6FA"), Color.parseColor("#EDF4FC"), Color.parseColor("#F7F9FC")),
                        null, Shader.TileMode.CLAMP)
                    c.drawRect(bounds, p); p.shader = null
                }
                MobileProfileId.ARC -> {
                    p.shader = LinearGradient(0f, 0f, w, h,
                        if (dark) intArrayOf(Color.parseColor("#321F2D"), Color.parseColor("#1D1623"), Color.parseColor("#15131B"))
                        else intArrayOf(Color.parseColor("#F8E5E3"), Color.parseColor("#EFE7F4"), Color.parseColor("#F6F1EF")),
                        null, Shader.TileMode.CLAMP)
                    c.drawRect(bounds, p); p.shader = null
                }
                MobileProfileId.SAFARI -> {
                    p.color = if (dark) Color.parseColor("#000000") else Color.parseColor("#F2F2F7")
                    c.drawRect(bounds, p)
                }
                MobileProfileId.CHROME -> {
                    p.color = if (dark) Color.parseColor("#202124") else Color.parseColor("#FFFFFF")
                    c.drawRect(bounds, p)
                }
                MobileProfileId.VIVALDI -> {
                    p.color = if (dark) Color.parseColor("#1C1D22") else Color.parseColor("#F2F3F5")
                    c.drawRect(bounds, p)
                }
                MobileProfileId.ZEN -> {
                    p.shader = LinearGradient(0f, 0f, w, h,
                        if (dark) intArrayOf(Color.parseColor("#141418"), Color.parseColor("#0D0D10"))
                        else intArrayOf(Color.parseColor("#F5F5F8"), Color.parseColor("#ECECF1")),
                        null, Shader.TileMode.CLAMP)
                    c.drawRect(bounds, p); p.shader = null
                }
                MobileProfileId.BRAVE -> {
                    p.shader = LinearGradient(0f, 0f, 0f, h,
                        intArrayOf(Color.parseColor("#24303F"), Color.parseColor("#151A22")),
                        null, Shader.TileMode.CLAMP)
                    c.drawRect(bounds, p); p.shader = null
                }
                MobileProfileId.VOID -> {
                    p.color = if (dark) Color.parseColor("#08080A") else Color.parseColor("#F7F7F8")
                    c.drawRect(bounds, p)
                }
            }
        }
        override fun setAlpha(alpha: Int) { p.alpha = alpha }
        override fun setColorFilter(cf: ColorFilter?) { p.colorFilter = cf }
        @Deprecated("Deprecated in Java")
        override fun getOpacity(): Int = PixelFormat.OPAQUE
    }

    /** Clean brand-colored square/circle tile icon for common sites (YouTube, Wikipedia, GitHub, Telegram, Reddit, MDN, etc.). */
    fun siteTileBg(url: String): Pair<Int, String> {
        val h = VoidUrls.hostOf(url).lowercase()
        return when {
            h.contains("youtube") -> Color.parseColor("#E62117") to "▶"
            h.contains("github") -> Color.parseColor("#181717") to "GH"
            h.contains("wikipedia") -> Color.parseColor("#F5F5F7") to "W"
            h.contains("telegram") -> Color.parseColor("#229ED9") to "TG"
            h.contains("reddit") -> Color.parseColor("#FF4500") to "r/"
            h.contains("mozilla") || h.contains("mdn") -> Color.parseColor("#1B1B1F") to "M"
            h.contains("google") -> Color.parseColor("#4285F4") to "G"
            h.contains("amazon") -> Color.parseColor("#232F3E") to "a"
            h.contains("booking") -> Color.parseColor("#003580") to "B."
            h.contains("x.com") || h.contains("twitter") -> Color.parseColor("#000000") to "X"
            else -> {
                val hue = ((h.hashCode() and 0x7FFFFFFF) % 360).toFloat()
                Color.HSVToColor(floatArrayOf(hue, 0.35f, 0.30f)) to (h.firstOrNull()?.uppercase() ?: "W")
            }
        }
    }
}
