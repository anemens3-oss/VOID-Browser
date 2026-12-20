package space.voidbrowser

import android.content.Context
import android.graphics.*
import android.view.View

/**
 * Miniature Canvas phone preview rendering each profile's real structural anatomy
 * (top vs bottom bar, floating pill, capsule, tab strip, waves, Privacy Hub, pink FAB, chamfer tiles).
 */
class VoidProfilePreview(
    context: Context,
    private val spec: MobileProfileSpec,
    private val dark: Boolean
) : View(context) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val bgDrawable = VoidProfileIcons.profileBackdrop(spec.id, dark)

    override fun onDraw(c: Canvas) {
        super.onDraw(c)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 2f || h <= 2f) return
        val rad = w * 0.14f
        val clip = Path().apply { addRoundRect(RectF(1f, 1f, w - 1f, h - 1f), rad, rad, Path.Direction.CW) }
        c.save()
        c.clipPath(clip)

        bgDrawable.setBounds(0, 0, width, height)
        bgDrawable.draw(c)

        val surface = if (dark) spec.surfaceDark else spec.surfaceLight
        val card = if (dark) spec.cardDark else spec.cardLight
        val ink = if (dark) spec.inkDark else spec.inkLight
        val accent = spec.accent

        when (spec.id) {
            MobileProfileId.CHROME -> {
                // Top rounded address pill + 2x4 dots + bottom 5-icon bar
                p.color = card
                c.drawRoundRect(RectF(w * 0.08f, h * 0.06f, w * 0.92f, h * 0.16f), h * 0.05f, h * 0.05f, p)
                p.color = accent
                c.drawCircle(w * 0.16f, h * 0.11f, w * 0.028f, p)
                p.color = ink; p.alpha = 55
                for (r in 0..1) for (col in 0..3) {
                    c.drawCircle(w * (0.2f + col * 0.2f), h * (0.34f + r * 0.14f), w * 0.065f, p)
                }
                p.alpha = 255; p.color = surface
                c.drawRect(0f, h * 0.84f, w, h, p)
                drawDotsRow(c, w, h * 0.92f, 5, ink)
            }
            MobileProfileId.FIREFOX -> {
                // Centered logo + horizontal shortcut circles + shield pill + bottom search pill
                p.color = Color.parseColor("#FF4F5E")
                c.drawCircle(w * 0.5f, h * 0.22f, w * 0.09f, p)
                p.color = Color.WHITE
                for (i in 0..3) c.drawCircle(w * (0.18f + i * 0.21f), h * 0.42f, w * 0.065f, p)
                c.drawRoundRect(RectF(w * 0.24f, h * 0.54f, w * 0.76f, h * 0.62f), h * 0.04f, h * 0.04f, p)
                c.drawRoundRect(RectF(w * 0.08f, h * 0.83f, w * 0.76f, h * 0.94f), h * 0.055f, h * 0.055f, p)
                p.color = accent
                c.drawCircle(w * 0.16f, h * 0.885f, w * 0.03f, p)
            }
            MobileProfileId.EDGE -> {
                // Top omnibox + tile grid + bottom bar with center elevated AI dot
                p.color = surface
                c.drawRoundRect(RectF(w * 0.08f, h * 0.07f, w * 0.92f, h * 0.16f), h * 0.04f, h * 0.04f, p)
                p.color = card
                for (r in 0..1) for (col in 0..3) {
                    val x = w * (0.09f + col * 0.21f)
                    val y = h * (0.28f + r * 0.14f)
                    c.drawRoundRect(RectF(x, y, x + w * 0.17f, y + h * 0.10f), w * 0.04f, w * 0.04f, p)
                }
                p.color = surface; c.drawRect(0f, h * 0.84f, w, h, p)
                drawDotsRow(c, w, h * 0.92f, 5, ink)
                p.color = accent; c.drawCircle(w * 0.5f, h * 0.84f, w * 0.09f, p)
            }
            MobileProfileId.SAFARI -> {
                // Favorites 4-col squares + floating bottom capsule + bottom toolbar
                p.color = accent
                for (col in 0..3) {
                    val x = w * (0.09f + col * 0.21f)
                    p.color = when (col) { 0 -> Color.parseColor("#E62117"); 1 -> Color.parseColor("#007AFF"); 2 -> Color.parseColor("#181717"); else -> Color.parseColor("#34C759") }
                    c.drawRoundRect(RectF(x, h * 0.22f, x + w * 0.17f, h * 0.34f), w * 0.04f, w * 0.04f, p)
                }
                p.color = surface
                c.drawRoundRect(RectF(w * 0.08f, h * 0.72f, w * 0.92f, h * 0.82f), h * 0.05f, h * 0.05f, p)
                c.drawRect(0f, h * 0.85f, w, h, p)
                drawDotsRow(c, w, h * 0.92f, 5, Color.parseColor("#007AFF"))
            }
            MobileProfileId.OPERA -> {
                // Thin wordmark bar + search pill + 4 circles + feed card + bottom nav
                p.color = ink; p.alpha = 180
                c.drawRoundRect(RectF(w * 0.28f, h * 0.12f, w * 0.72f, h * 0.18f), 4f, 4f, p)
                p.alpha = 255; p.color = Color.WHITE
                c.drawRoundRect(RectF(w * 0.09f, h * 0.24f, w * 0.91f, h * 0.33f), h * 0.045f, h * 0.045f, p)
                for (col in 0..3) {
                    p.color = when (col) { 0 -> Color.parseColor("#4285F4"); 1 -> Color.parseColor("#FF0000"); 2 -> Color.parseColor("#003580"); else -> Color.parseColor("#111114") }
                    c.drawCircle(w * (0.19f + col * 0.205f), h * 0.44f, w * 0.072f, p)
                }
                p.color = Color.WHITE
                c.drawRoundRect(RectF(w * 0.08f, h * 0.56f, w * 0.92f, h * 0.74f), w * 0.06f, w * 0.06f, p)
                p.color = surface; c.drawRect(0f, h * 0.85f, w, h, p)
                drawDotsRow(c, w, h * 0.925f, 5, ink)
            }
            MobileProfileId.BRAVE -> {
                // Frosted Privacy Hub card + 4 square tiles + bottom shields address bar + 5 nav
                p.color = 0xAA1F242D.toInt()
                c.drawRoundRect(RectF(w * 0.07f, h * 0.07f, w * 0.93f, h * 0.26f), w * 0.07f, w * 0.07f, p)
                p.color = Color.parseColor("#FB542B")
                c.drawCircle(w * 0.24f, h * 0.165f, w * 0.055f, p)
                p.color = Color.parseColor("#9B87F5")
                c.drawCircle(w * 0.5f, h * 0.165f, w * 0.055f, p)
                p.color = Color.WHITE
                c.drawCircle(w * 0.76f, h * 0.165f, w * 0.055f, p)
                for (col in 0..3) {
                    val x = w * (0.09f + col * 0.21f)
                    c.drawRoundRect(RectF(x, h * 0.34f, x + w * 0.17f, h * 0.46f), w * 0.04f, w * 0.04f, p)
                }
                p.color = Color.WHITE
                c.drawRoundRect(RectF(w * 0.07f, h * 0.73f, w * 0.78f, h * 0.83f), h * 0.04f, h * 0.04f, p)
                p.color = Color.parseColor("#FB542B")
                c.drawCircle(w * 0.87f, h * 0.78f, w * 0.045f, p)
                p.color = surface; c.drawRect(0f, h * 0.85f, w, h, p)
                drawDotsRow(c, w, h * 0.925f, 5, ink)
            }
            MobileProfileId.VIVALDI -> {
                // Top horizontal mini tab strip + red active indicator + bottom panel bar
                p.color = surface; c.drawRect(0f, 0f, w, h * 0.12f, p)
                p.color = accent; c.drawRect(w * 0.04f, h * 0.02f, w * 0.42f, h * 0.12f, p)
                p.color = card; c.drawRect(w * 0.44f, h * 0.02f, w * 0.82f, h * 0.12f, p)
                for (r in 0..1) for (col in 0..2) {
                    val x = w * (0.08f + col * 0.29f)
                    val y = h * (0.24f + r * 0.19f)
                    c.drawRoundRect(RectF(x, y, x + w * 0.25f, y + h * 0.14f), w * 0.03f, w * 0.03f, p)
                }
                p.color = surface; c.drawRect(0f, h * 0.85f, w, h, p)
                drawDotsRow(c, w, h * 0.925f, 5, ink)
            }
            MobileProfileId.OPERA_GX -> {
                // Crimson O-ring + chamfered underline search + angular tiles + pink center FAB
                p.color = Color.parseColor("#FA1E4E")
                p.style = Paint.Style.STROKE; p.strokeWidth = w * 0.04f
                c.drawCircle(w * 0.5f, h * 0.15f, w * 0.085f, p)
                p.style = Paint.Style.FILL
                p.color = 0xFF1A1019.toInt()
                c.drawRect(w * 0.09f, h * 0.29f, w * 0.91f, h * 0.37f, p)
                p.color = Color.parseColor("#FA1E4E")
                c.drawRect(w * 0.09f, h * 0.365f, w * 0.91f, h * 0.38f, p)
                for (r in 0..1) for (col in 0..3) {
                    val x = w * (0.09f + col * 0.21f)
                    val y = h * (0.44f + r * 0.14f)
                    p.color = if (r == 0 && col == 0) Color.parseColor("#FF4500") else Color.parseColor("#2A1622")
                    c.drawRect(x, y, x + w * 0.16f, y + h * 0.10f, p)
                }
                p.color = Color.parseColor("#FA1E4E")
                c.drawCircle(w * 0.5f, h * 0.87f, w * 0.105f, p)
            }
            MobileProfileId.ARC -> {
                // Floating rounded pills + Ask AI button + minimal 3-slot dock
                p.color = surface
                c.drawRoundRect(RectF(w * 0.12f, h * 0.24f, w * 0.88f, h * 0.36f), h * 0.06f, h * 0.06f, p)
                p.color = accent
                c.drawRoundRect(RectF(w * 0.18f, h * 0.42f, w * 0.82f, h * 0.51f), h * 0.045f, h * 0.045f, p)
                p.color = card
                for (col in 0..2) {
                    val x = w * (0.10f + col * 0.28f)
                    c.drawRoundRect(RectF(x, h * 0.58f, x + w * 0.24f, h * 0.67f), w * 0.05f, w * 0.05f, p)
                }
                p.color = surface
                c.drawRoundRect(RectF(w * 0.22f, h * 0.82f, w * 0.78f, h * 0.92f), h * 0.05f, h * 0.05f, p)
            }
            MobileProfileId.ZEN -> {
                // Ultra-clean maximized viewport + tiny floating pill at bottom
                p.color = ink; p.alpha = 180
                c.drawRoundRect(RectF(w * 0.30f, h * 0.28f, w * 0.70f, h * 0.34f), 4f, 4f, p)
                p.alpha = 255
                p.color = if (dark) 0xEE1F1F24.toInt() else 0xEEFFFFFF.toInt()
                c.drawRoundRect(RectF(w * 0.14f, h * 0.82f, w * 0.86f, h * 0.92f), h * 0.05f, h * 0.05f, p)
            }
            MobileProfileId.VOID -> {
                // Monochrome minimalist VOID mark + hairline omnibox + clean 2x2 grid + bottom dock
                p.color = ink
                c.drawCircle(w * 0.5f, h * 0.18f, w * 0.08f, p)
                p.color = card
                c.drawRoundRect(RectF(w * 0.1f, h * 0.33f, w * 0.9f, h * 0.43f), w * 0.06f, w * 0.06f, p)
                for (r in 0..1) for (col in 0..1) {
                    val x = w * (0.1f + col * 0.42f)
                    val y = h * (0.49f + r * 0.13f)
                    c.drawRoundRect(RectF(x, y, x + w * 0.38f, y + h * 0.10f), w * 0.05f, w * 0.05f, p)
                }
                p.color = surface; c.drawRect(0f, h * 0.84f, w, h, p)
                drawDotsRow(c, w, h * 0.92f, 5, ink)
            }
        }
        c.restore()
        // Outer subtle hairline frame
        p.style = Paint.Style.STROKE
        p.strokeWidth = 2f
        p.color = if (dark) 0x33FFFFFF else 0x22000000
        c.drawRoundRect(RectF(1f, 1f, w - 1f, h - 1f), rad, rad, p)
        p.style = Paint.Style.FILL
    }

    private fun drawDotsRow(c: Canvas, w: Float, y: Float, count: Int, color: Int) {
        p.color = color; p.alpha = 185
        val step = w / (count + 1)
        for (i in 1..count) c.drawCircle(step * i, y, w * 0.028f, p)
        p.alpha = 255
    }
}
