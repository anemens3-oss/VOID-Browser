package space.voidbrowser

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.view.View

data class VoidPalette(
    val dark: Boolean,
    val bg: Int,
    val surface: Int,
    val surfaceGlass: Int,
    val card: Int,
    val border: Int,
    val ink: Int,
    val muted: Int,
    val accent: Int,
    val accentSoft: Int,
    val danger: Int
)

object VoidTheme {
    fun palette(dark: Boolean): VoidPalette = if (dark) {
        VoidPalette(
            dark = true,
            bg = Color.parseColor("#0B0E14"),
            surface = Color.parseColor("#131823"),
            surfaceGlass = Color.parseColor("#D9131823"),
            card = Color.parseColor("#1B2230"),
            border = Color.parseColor("#2E384D"),
            ink = Color.parseColor("#F1F4F9"),
            muted = Color.parseColor("#9AA4B7"),
            accent = Color.parseColor("#6EA8FE"),
            accentSoft = Color.parseColor("#2B6EA8FE"),
            danger = Color.parseColor("#F87171")
        )
    } else {
        VoidPalette(
            dark = false,
            bg = Color.parseColor("#F3F5F8"),
            surface = Color.parseColor("#FFFFFF"),
            surfaceGlass = Color.parseColor("#E6FFFFFF"),
            card = Color.parseColor("#E8EDF4"),
            border = Color.parseColor("#CFD7E3"),
            ink = Color.parseColor("#11161F"),
            muted = Color.parseColor("#5C6678"),
            accent = Color.parseColor("#2563EB"),
            accentSoft = Color.parseColor("#1F2563EB"),
            danger = Color.parseColor("#DC2626")
        )
    }

    fun dp(ctx: Context, value: Int): Int =
        (value * ctx.resources.displayMetrics.density).toInt()

    fun rounded(ctx: Context, fill: Int, radiusDp: Int, strokeColor: Int = 0, strokeDp: Int = 1): GradientDrawable =
        GradientDrawable().apply {
            setColor(fill)
            cornerRadius = dp(ctx, radiusDp).toFloat()
            if (strokeColor != 0) setStroke(dp(ctx, strokeDp).coerceAtLeast(1), strokeColor)
        }

    fun ripple(ctx: Context, fill: Int, radiusDp: Int, rippleColor: Int = 0x336EA8FE): RippleDrawable {
        val content = rounded(ctx, fill, radiusDp)
        val mask = rounded(ctx, Color.WHITE, radiusDp)
        return RippleDrawable(ColorStateList.valueOf(rippleColor), content, mask)
    }

    fun flatRipple(rippleColor: Int = 0x2E6EA8FE): RippleDrawable =
        RippleDrawable(ColorStateList.valueOf(rippleColor), null, ColorDrawable(Color.WHITE))

    fun applyFadeSlideIn(v: View, offsetY: Float = 18f, duration: Long = 220L) {
        v.alpha = 0f
        v.translationY = offsetY
        v.animate().alpha(1f).translationY(0f).setDuration(duration).start()
    }
}
