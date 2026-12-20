package space.voidbrowser

import android.app.AlertDialog
import android.app.PictureInPictureParams
import android.content.*
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.text.InputType
import android.util.Rational
import android.view.*
import android.view.inputmethod.*
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import org.json.JSONArray
import org.mozilla.geckoview.*
import java.net.URI
import kotlin.concurrent.thread

class MainActivity : ComponentActivity() {
    private val tv=BuildConfig.TELEVISION
    private val limited by lazy { tv || getSystemService(android.app.ActivityManager::class.java).isLowRamDevice }
    private fun shape(color:Int,radius:Int=12)=android.graphics.drawable.GradientDrawable().apply{
        setColor(color);cornerRadius=dp(radius).toFloat()
    }
    private fun focusStyle(b:Button,fill:Int=Color.TRANSPARENT){
        b.isFocusable=true
        b.background=android.graphics.drawable.StateListDrawable().apply{
            addState(intArrayOf(android.R.attr.state_focused),shape(Color.WHITE))
            addState(intArrayOf(android.R.attr.state_pressed),shape(Color.LTGRAY))
            addState(intArrayOf(),shape(fill))
        }
        b.setTextColor(android.content.res.ColorStateList(
            arrayOf(intArrayOf(-android.R.attr.state_enabled),intArrayOf(android.R.attr.state_focused),intArrayOf(android.R.attr.state_pressed),intArrayOf()),
            intArrayOf(Color.GRAY,Color.BLACK,Color.BLACK,if(darkMode||tv||fill!=Color.TRANSPARENT) Color.WHITE else Color.BLACK)))
    }
    companion object { private var runtime: GeckoRuntime? = null }
    private val prefs by lazy { getSharedPreferences("void", MODE_PRIVATE) }
    private val tabs = mutableListOf<Tab>()
    private lateinit var active: Tab
    private lateinit var view: GeckoView
    private lateinit var address: EditText
    private lateinit var count: Button
    private lateinit var home: LinearLayout
    private lateinit var backButton: Button
    private lateinit var nextButton: Button
    private lateinit var status: TextView
    private lateinit var bottomBar: LinearLayout
    private var darkMode = true
    private var chooseFile: ((Uri?)->Unit)?=null
    private val picker=registerForActivityResult(ActivityResultContracts.OpenDocument()){uri->
        val result=chooseFile
        chooseFile=null
        result?.invoke(uri)
    }
    private val engines = linkedMapOf("Google" to "https://www.google.com/search?q=", "DuckDuckGo" to "https://duckduckgo.com/?q=", "Bing" to "https://www.bing.com/search?q=", "Brave" to "https://search.brave.com/search?q=")
    private fun dp(i:Int)=(i*resources.displayMetrics.density).toInt()
    private fun row(vertical:Boolean=false)=LinearLayout(this).apply { if(vertical)orientation=LinearLayout.VERTICAL;gravity=Gravity.CENTER }
    private fun button(label:String,fn:()->Unit)=Button(this).apply {
        text=label; isAllCaps=false; textSize=16f; minWidth=0; minimumWidth=0
        setPadding(dp(6),0,dp(6),0)
        stateListAnimator=null;setOnClickListener{fn()}
        if(tv)textSize=19f
        focusStyle(this)
    }
    private fun list(key:String):List<String>{
        val a=JSONArray(prefs.getString(key,"[]"))
        return List(a.length()){a.getString(it)}
    }
    private fun save(key:String,urls:List<String>){ prefs.edit().putString(key,JSONArray(urls).toString()).apply() }
    private fun persist(){
        if(!::active.isInitialized)return
        val normal=tabs.filter{!it.incognito}
        save("tabs",normal.map{it.url});save("groups",normal.map{it.group})
        prefs.edit().putInt("current",normal.indexOf(active).coerceAtLeast(0)).apply()
    }
    private fun allowed(value:String)=runCatching{ val u=URI(value); u.scheme in listOf("https","http") && !u.host.isNullOrEmpty() && u.userInfo==null }.getOrDefault(false)
    private fun toast(msg:String)=Toast.makeText(this,msg,Toast.LENGTH_SHORT).show()
    private fun navigate(raw:String){
        val s=raw.trim()
        if(s.isBlank())return
        val engine=if(active.incognito)"DuckDuckGo" else prefs.getString("engine","Google")
        val url=when {
            allowed(s)->s
            s.contains(".") && !s.contains(" ") && allowed("https://$s")->"https://$s"
            s.contains("://")||s.startsWith("javascript:")->return toast("Недопустимый адрес")
            else->engines.getValue(engine?:"Google")+Uri.encode(s)
        }
        address.clearFocus()
        getSystemService(InputMethodManager::class.java).hideSoftInputFromWindow(address.windowToken,0)
        active.url=url
        if(!active.session.isOpen){
            active.session.open(engineRuntime())
            view.setSession(active.session)
            active.session.setActive(true)
        }
        refresh()
        view.requestFocus()
        active.session.loadUri(url)
    }
    private inner class Tab(val incognito:Boolean,var url:String=""){
        var group=""
        var title=""
        var back=false
        var forward=false
        val session=GeckoSession(GeckoSessionSettings.Builder().usePrivateMode(incognito).useTrackingProtection(true).build())
        init {
            session.navigationDelegate=object:GeckoSession.NavigationDelegate {
                override fun onLocationChange(s:GeckoSession,u:String?,permissions:MutableList<GeckoSession.PermissionDelegate.ContentPermission>,gesture:Boolean) {
                    if(u!=null && allowed(u)){
                        url=u
                        if(!incognito){
                            save("history",(listOf(u)+list("history").filter{it!=u}).take(250))
                            save("visits",(listOf(u)+list("visits")).take(100))
                        }
                        if(::active.isInitialized && s===active.session)refresh()
                        persist()
                    }
                }
                override fun onCanGoBack(s:GeckoSession,can:Boolean){back=can;if(::active.isInitialized)refresh()}
                override fun onCanGoForward(s:GeckoSession,can:Boolean){forward=can;if(::active.isInitialized)refresh()}
                override fun onNewSession(s:GeckoSession,uri:String):GeckoResult<GeckoSession>?{
                    if(!allowed(uri))return null
                    window.decorView.post { open(uri,incognito) }
                    return null
                }
                override fun onLoadRequest(s:GeckoSession,request:GeckoSession.NavigationDelegate.LoadRequest):GeckoResult<AllowOrDeny>? {
                    return if(allowed(request.uri)) null else GeckoResult.fromValue(AllowOrDeny.DENY)
                }
            }
            session.promptDelegate=object:GeckoSession.PromptDelegate{
                override fun onFilePrompt(s:GeckoSession,prompt:GeckoSession.PromptDelegate.FilePrompt):GeckoResult<GeckoSession.PromptDelegate.PromptResponse>{
                    if(s!==active.session || chooseFile!=null)return GeckoResult.fromValue(prompt.dismiss())
                    val result=GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                    val source=url
                    chooseFile={uri->
                        result.complete(if(uri==null||s!==active.session||source!=url)prompt.dismiss()
                            else prompt.confirm(this@MainActivity,uri))
                    }
                    picker.launch(arrayOf("*/*"))
                    return result
                }
            }
            session.contentDelegate=object:GeckoSession.ContentDelegate{
                override fun onTitleChange(s:GeckoSession,title:String?){this@Tab.title=title.orEmpty()}
                override fun onExternalResponse(s:GeckoSession,response:WebResponse){
                    val stream=response.body?:return
                    val name=Uri.parse(response.uri).lastPathSegment?.replace(Regex("[^A-Za-z0-9._-]"),"_")?.take(100)?.takeIf{it.isNotBlank()}?:"download.bin"
                    AlertDialog.Builder(this@MainActivity).setTitle("Сохранить в Downloads?").setMessage(name)
                        .setNegativeButton("Отмена"){_,_->stream.close()}.setOnCancelListener{stream.close()}
                        .setPositiveButton("Сохранить"){_,_->thread {
                            val collection=MediaStore.Downloads.EXTERNAL_CONTENT_URI
                            var dest:Uri?=null
                            try {
                                val values=ContentValues().apply{put("_display_name",name);put("is_pending",1)}
                                val file=contentResolver.insert(collection,values)?:error("file")
                                dest=file
                                stream.use{input->checkNotNull(contentResolver.openOutputStream(file)).use{input.copyTo(it)}}
                                contentResolver.update(file,ContentValues().apply{put("is_pending",0)},null,null)
                                runOnUiThread{toast("Файл сохранён")}
                            }catch(e:Exception){dest?.let{contentResolver.delete(it,null,null)};runOnUiThread{toast("Ошибка загрузки")}}
                        }}.show()
                }
            }
        }
    }
    private fun select(tab:Tab){
        if(::active.isInitialized && active.session.isOpen){active.session.setActive(false);view.releaseSession()}
        active=tab
        address.clearFocus()
        if(tab.url.isBlank()){
            refresh();persist()
            if(tv)home.post{home.getChildAt(if(tab.incognito)2 else 1)?.requestFocus()}
            return
        }
        if(!tab.session.isOpen){
            tab.session.open(engineRuntime())
            if(allowed(tab.url))tab.session.loadUri(tab.url)
        }
        view.setSession(tab.session)
        tab.session.setActive(true)
        if(limited) tabs.filter { it!==tab && it.session.isOpen && it.url.isBlank() }.forEach { it.session.close() }
        refresh();persist()
    }
    private fun open(url:String="",priv:Boolean=false){val tab=Tab(priv,url);tabs.add(tab);select(tab)}
    private fun close(){
        val old=active;tabs.remove(old);savedShots.remove(old)
        if(tabs.isEmpty())open() else select(tabs.last())
        if(old.session.isOpen)old.session.close()
    }
    private fun refresh(){
        count.text=tabs.size.toString()
        if(!address.hasFocus())address.setText(active.url)
        backButton.isEnabled=active.back;nextButton.isEnabled=active.forward
        view.visibility=if(active.url.isEmpty())View.GONE else View.VISIBLE
        landing.visibility=if(active.url.isEmpty())View.VISIBLE else View.GONE
        if(active.url.isEmpty())drawHome()
        status.text=(if(active.incognito)"Инкогнито  " else "")+(if(active.url.startsWith("http:"))"HTTP" else "")
        status.visibility=if(status.text.isEmpty())View.GONE else View.VISIBLE
    }

    private fun choices(title:String,labels:List<String>,fn:(Int)->Unit){
        AlertDialog.Builder(this).setTitle(title).setItems(labels.toTypedArray()){_,i->fn(i)}.show()
    }
    private fun library(key:String){
        val urls=list(key)
        if(urls.isEmpty())return toast("Список пуст")
        choices(if(key=="history")"История" else "Закладки",urls){navigate(urls[it])}
    }
    private lateinit var landing:ScrollView
    private val savedShots=mutableMapOf<Tab,android.graphics.Bitmap>()
    private fun focusAddress(){
        address.requestFocus();address.selectAll()
        getSystemService(InputMethodManager::class.java).showSoftInput(address,InputMethodManager.SHOW_IMPLICIT)
    }
    private fun pill(label:String,fn:()->Unit)=button(label,fn).apply{
        textSize=if(tv)20f else 15f
        setTextColor(Color.WHITE)
        minHeight=dp(48)
        focusStyle(this,0xe5212224.toInt())
    }
    private fun drawHome(){
        if(!::landing.isInitialized)return
        home.removeAllViews()
        val key=prefs.getInt("wall",0)
        if(tv){landing.setBackgroundColor(0xff101112.toInt())}
        else if(landing.tag!=key){
            landing.tag=key
            val photo=assets.open("bg$key.jpg").use{android.graphics.BitmapFactory.decodeStream(it,null,android.graphics.BitmapFactory.Options().apply{inSampleSize=2})}?:return
            landing.background=object:android.graphics.drawable.BitmapDrawable(resources,photo){
                override fun draw(canvas:android.graphics.Canvas){
                    val ratio=maxOf(bounds.width().toFloat()/photo.width,bounds.height().toFloat()/photo.height)
                    val w=ratio*photo.width;val h=ratio*photo.height
                    val x=(bounds.width()-w)/2;val y=(bounds.height()-h)/2
                    canvas.drawBitmap(photo,null,android.graphics.RectF(x,y,x+w,y+h),paint)
                    canvas.drawColor(0x72061528)
                }
            }
        }
        fun tile(text:String,fn:()->Unit){home.addView(pill(text,fn),LinearLayout.LayoutParams(-1,dp(52)).apply{topMargin=dp(9)})}
        home.addView(TextView(this).apply{text="VOID";letterSpacing=.18f;textSize=if(tv)32f else 22f;gravity=Gravity.CENTER;setTextColor(Color.WHITE)})
        if(active.incognito)home.addView(TextView(this).apply{text="Инкогнито";textSize=16f;gravity=Gravity.CENTER;setTextColor(Color.WHITE)})
        if(prefs.getBoolean("clock",true)&&!tv)home.addView(TextClock(this).apply{format24Hour="HH:mm";format12Hour="h:mm";textSize=46f;gravity=Gravity.CENTER;setTextColor(Color.WHITE)})
        tile("Поиск или адрес"){focusAddress()}
        val quick=row()
        listOf("Wikipedia" to "https://www.wikipedia.org","GitHub" to "https://github.com").forEach{(name,uri)->quick.addView(pill(name){navigate(uri)},LinearLayout.LayoutParams(0,dp(48),1f).apply{setMargins(dp(2),dp(12),dp(2),dp(4))})}
        home.addView(quick)
        val links=row()
        val actions=linkedMapOf<String,()->Unit>("Закладки" to {library("marks")},"История" to {library("history")})
        if(tv){actions["Вкладки"]={tabGrid()};actions["Настройки"]={mobileSettings()}}
        actions.forEach{(label,fn)->links.addView(pill(label,fn),LinearLayout.LayoutParams(0,dp(54),1f).apply{setMargins(dp(2),dp(4),dp(2),dp(4))})}
        home.addView(links)
        if(!active.incognito){
            val top=list("visits").groupingBy{Uri.parse(it).host}.eachCount()
            val frequent=list("history").distinctBy{Uri.parse(it).host}.filter{(top[Uri.parse(it).host]?:0)>1}.sortedByDescending{top[Uri.parse(it).host]}.take(3)
            for((label,items) in listOf("Избранное" to list("marks").take(3),"Часто посещаемые" to frequent,"Недавние" to list("history").filterNot{it in frequent}.take(3))){
                if(items.isEmpty())continue
                home.addView(TextView(this).apply{text=label;textSize=if(tv)20f else 15f;setTextColor(Color.WHITE);setPadding(0,dp(16),0,0)})
                items.forEach{uri->tile(Uri.parse(uri).host?:uri){navigate(uri)}}
            }
        }
        if(!tv)tile("Оформление и поиск"){mobileSettings()}
    }
    private fun mobileSettings(){
        val actions=linkedMapOf<String,()->Unit>(
            "Поисковая система" to {choices("Поиск",engines.keys.toList()){prefs.edit().putString("engine",engines.keys.elementAt(it)).apply()}},
            "Тема (Система / Тёмная / Светлая)" to {choices("Тема",listOf("Система","Тёмная","Светлая")){prefs.edit().putInt("themeMode",it).apply();recreate()}},
            "Сменить обои" to {choices("Обои",listOf("Альмзе · Isiwal","Хунань · chensiyuan","Утро · Kuhnmi")){prefs.edit().putInt("wall",listOf(0,1,6)[it]).apply();drawHome()}},
            "Показать или скрыть часы" to {prefs.edit().putBoolean("clock",!prefs.getBoolean("clock",true)).apply();drawHome()},
            "Приватность и данные" to {privacy()},
            "Очистить историю" to {save("history",emptyList());save("visits",emptyList());drawHome()},
            "Расширения Mozilla" to {addons()},
            "Картинка в картинке (PiP)" to {enterPip()},
            "Лицензии фотографий" to {AlertDialog.Builder(this).setMessage(assets.open("LICENSES.md").bufferedReader().use{it.readText()}).setPositiveButton("Закрыть",null).show()}
        )
        val box=row(true).apply{setPadding(dp(16),dp(8),dp(16),dp(12))}
        val filter=EditText(this).apply{hint="Поиск настроек";setSingleLine()}
        box.addView(filter,-1,dp(54))
        val content=row(true);box.addView(content)
        val d=AlertDialog.Builder(this).setTitle("Настройки VOID").setView(ScrollView(this).apply{addView(box)}).setNegativeButton("Назад",null).create()
        actions.forEach{(name,fn)->content.addView(button(name){d.dismiss();fn()}.apply{gravity=Gravity.START or Gravity.CENTER_VERTICAL},-1,dp(52))}
        filter.addTextChangedListener(object:android.text.TextWatcher{
            override fun afterTextChanged(v:android.text.Editable?){for(i in 0 until content.childCount){val item=content.getChildAt(i) as Button;item.visibility=if(item.text.contains(v.toString(),true))View.VISIBLE else View.GONE}}
            override fun beforeTextChanged(v:CharSequence?,a:Int,b:Int,c:Int){}
            override fun onTextChanged(v:CharSequence?,a:Int,b:Int,c:Int){}
        })
        d.show()
    }
    private fun tabGrid(){
        val grid=GridLayout(this).apply{columnCount=when{tv->4;resources.configuration.screenWidthDp>=600->3;resources.configuration.screenWidthDp<360->1;else->2}}
        val dialog=AlertDialog.Builder(this).setTitle("Вкладки").setView(ScrollView(this).apply{addView(grid)}).setPositiveButton("+ Новая"){_,_->open()}.setNeutralButton("Инкогнито"){_,_->open(priv=true)}.create()
        var preview:ImageView?=null
        tabs.sortedBy{it.group}.forEach{tab->
            val card=row(true).apply{
                val panel=shape(if(darkMode)0xff232323.toInt() else 0xfff9f9f9.toInt())
                if(tab===active)panel.setStroke(dp(2),if(darkMode)Color.WHITE else Color.DKGRAY)
                background=panel
                setPadding(dp(6),dp(6),dp(6),dp(4))
            }
            val pic=ImageView(this).apply{scaleType=ImageView.ScaleType.CENTER_CROP;setBackgroundColor(Color.parseColor("#253443"));if(savedShots[tab]!=null)setImageBitmap(savedShots[tab]) else {scaleType=ImageView.ScaleType.CENTER_INSIDE;setImageResource(R.drawable.void_icon);setPadding(dp(18),dp(18),dp(18),dp(18))};setOnClickListener{dialog.dismiss();select(tab)}}
            if(tab===active)preview=pic
            pic.isFocusable=false
            card.addView(pic,-1,dp(if(tv)100 else 116))
            val title=(if(tab.incognito)"◐ " else "")+tab.group+" "+tab.title.ifBlank{Uri.parse(tab.url).host?:"Новая вкладка"}
            card.addView(button(title){dialog.dismiss();select(tab)}.apply{maxLines=1;ellipsize=android.text.TextUtils.TruncateAt.END;textSize=14f},-1,dp(48))
            val ops=row()
            ops.addView(button("Группа"){dialog.dismiss();choices("Группа",listOf("Без группы","Работа","Личное")){tab.group=listOf("","Работа","Личное")[it];persist();tabGrid()}},LinearLayout.LayoutParams(0,dp(48),1f))
            ops.addView(button("×"){dialog.dismiss();if(tab===active)close() else{tabs.remove(tab);savedShots.remove(tab);if(tab.session.isOpen)tab.session.close();refresh();persist()}}.apply{contentDescription="Закрыть вкладку $title"},dp(48),dp(48))
            card.addView(ops)
            grid.addView(card,GridLayout.LayoutParams().apply{width=0;columnSpec=GridLayout.spec(GridLayout.UNDEFINED,1f);setMargins(8,8,8,8)})
        }
        dialog.show()
        val current=active
        if(current.url.isNotBlank())view.capturePixels().accept({bmp->if(bmp!=null&&dialog.isShowing){
            val small=android.graphics.Bitmap.createScaledBitmap(bmp,300,300*bmp.height/bmp.width,true)
            preview?.apply{setPadding(0,0,0,0);scaleType=ImageView.ScaleType.CENTER_CROP;setImageBitmap(small)}
            if(!current.incognito){if(savedShots.size>=(if(limited)3 else 8))savedShots.remove(savedShots.keys.first());savedShots[current]=small}
        }},{})
    }

    private fun menu(){
        val options=linkedMapOf<String,()->Unit>(
            "Настройки" to {mobileSettings()},
            "Расширения" to {addons()},
            "Обновить" to {if(active.session.isOpen)active.session.reload() else drawHome()},
            "Новая вкладка" to {open()},
            "Инкогнито" to {open(priv=true)},
            "Закрыть вкладку" to {close()},
            "Закладки" to {library("marks")},
            "История" to {library("history")},
            "Загрузки" to {runCatching{startActivity(Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS))}.onFailure{toast("На устройстве нет приложения загрузок")};Unit},
            "Картинка в картинке (PiP)" to {enterPip()},
            "Поисковик" to {choices("Поиск",engines.keys.toList()){prefs.edit().putString("engine",engines.keys.elementAt(it)).apply()}},
            "Приватность" to {privacy()},
            "Очистить историю" to {save("history",emptyList());save("visits",emptyList());toast("История очищена")}
        )
        if(active.url.isNotEmpty()&&!active.incognito){
            val marks=list("marks");val u=active.url
            options[if(u in marks)"Убрать из закладок" else "Добавить в закладки"]={save("marks",if(u in marks)marks-u else listOf(u)+marks)}
        }
        if(tv){
            options["Адрес и поиск"]={focusAddress()}
            options["Вкладки"]={tabGrid()}
        }
        choices("VOID",options.keys.toList()){options.values.elementAt(it)()}
    }
    private fun engineRuntime():GeckoRuntime{
        if(runtime==null)runtime=GeckoRuntime.create(applicationContext)
        if(!configured){configured=true;configureExtensions()}
        return runtime!!
    }
    private var configured=false
    private val extensions get()=engineRuntime().webExtensionController
    private fun configureExtensions(){
        extensions.setPromptDelegate(object: WebExtensionController.PromptDelegate{
            override fun onInstallPromptRequest(ext:WebExtension,permissions:Array<String>,origins:Array<String>,collection:Array<String>):GeckoResult<WebExtension.PermissionPromptResponse>{
                val result=GeckoResult<WebExtension.PermissionPromptResponse>()
                fun answer(yes:Boolean){result.complete(WebExtension.PermissionPromptResponse(yes,false,false))}
                AlertDialog.Builder(this@MainActivity).setTitle(ext.metaData.name?:"Дополнение")
                    .setMessage("Разрешения и данные\n"+(permissions+origins+collection).joinToString("\n")+"\n\nРазрешения сайта могут давать доступ ко всему содержимому. В инкогнито доступ не предоставляется.")
                    .setNegativeButton("Отмена"){_,_->answer(false)}.setPositiveButton("Установить"){_,_->answer(true)}.setOnCancelListener{answer(false)}.show()
                return result
            }
        })
    }
    private fun addons(){
        val slugs=linkedMapOf("uBlock Origin" to "ublock-origin","Dark Reader" to "darkreader","Privacy Badger" to "privacy-badger17","Ghostery" to "ghostery","SponsorBlock" to "sponsorblock","AdGuard" to "adguard-adblocker")
        choices("Mozilla Add-ons",listOf("Установленные")+slugs.keys){n->
            if(n==0){
                extensions.list().accept({all->
                    val visible=all.orEmpty()
                    if(visible.isEmpty())toast("Нет установленных дополнений")
                    else choices("Расширения",visible.map{it.metaData.name.orEmpty()}){i->
                        val ext=visible[i]
                        choices(ext.metaData.name.orEmpty(),listOf(if(ext.metaData.enabled)"Выключить" else "Включить","Удалить")){action->
                            val op=if(action==1)extensions.uninstall(ext) else if(ext.metaData.enabled)extensions.disable(ext,WebExtensionController.EnableSource.USER) else extensions.enable(ext,WebExtensionController.EnableSource.USER)
                            op.accept({toast("Готово")},{toast("Ошибка изменения")})
                        }
                    }
                },{toast("Не удалось получить список")})
            }else{
                val slug=slugs.values.elementAt(n-1)
                toast("Проверяем Mozilla Add-ons…")
                thread{
                    try{
                        val connection=java.net.URL("https://addons.mozilla.org/api/v5/addons/addon/$slug/").openConnection().apply{connectTimeout=12000;readTimeout=12000}
                        val addon=org.json.JSONObject(connection.getInputStream().bufferedReader().use{it.readText()})
                        val current=addon.getJSONObject("current_version")
                        check(current.getJSONObject("compatibility").has("android"))
                        val url=current.getJSONObject("file").getString("url")
                        check(url.startsWith("https://addons.mozilla.org/firefox/downloads/"))
                        runOnUiThread{if(!isDestroyed)extensions.install(url).accept({toast("Установлено")},{toast("GeckoView отклонил установку")})}
                    }catch(e:Exception){runOnUiThread{toast("Проверьте сеть и совместимость дополнения")}}
                }
            }
        }
    }
    private fun privacy(){
        AlertDialog.Builder(this).setTitle("Приватность")
            .setMessage("Включена защита GeckoView от трекеров. Приложение не запрашивает доступ к камере, микрофону и местоположению. Загруженные файлы сохраняются и в инкогнито.\n\nОчистка данных сайтов завершит сеансы входа.")
            .setNegativeButton("Закрыть",null)
            .setPositiveButton("Очистить данные"){_,_->
                engineRuntime().storageController.clearData(StorageController.ClearFlags.ALL).accept(
                    {toast("Данные сайтов очищены")},{toast("Ошибка очистки")})
            }.show()
    }
    private fun enterPip(){
        try{
            val params=PictureInPictureParams.Builder().setAspectRatio(Rational(16,9)).build()
            enterPictureInPictureMode(params)
        }catch(e:Exception){toast("PiP недоступен на этом устройстве")}
    }
    override fun onPictureInPictureModeChanged(isInPictureInPictureMode:Boolean,newConfig:Configuration){
        super.onPictureInPictureModeChanged(isInPictureInPictureMode,newConfig)
        val hide=if(isInPictureInPictureMode)View.GONE else View.VISIBLE
        if(::address.isInitialized)address.visibility=hide
        if(::bottomBar.isInitialized)bottomBar.visibility=hide
        if(::status.isInitialized&&isInPictureInPictureMode)status.visibility=View.GONE
    }
    override fun onTrimMemory(level:Int){
        super.onTrimMemory(level)
        if(level>=ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW){
            savedShots.entries.removeIf{it.key!==active}
            if(::active.isInitialized)tabs.filter{it!==active&&it.session.isOpen}.forEach{it.session.setActive(false)}
        }
    }
    override fun onCreate(savedInstanceState:Bundle?){
        if(tv)setTheme(android.R.style.Theme_Material_NoActionBar_Fullscreen)
        super.onCreate(savedInstanceState)
        actionBar?.hide()
        val root=row(true)
        root.isFocusableInTouchMode=true
        val mode=prefs.getInt("themeMode",0)
        darkMode=tv || when(mode){1->true;2->false;else->(resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES}
        val dark=darkMode
        window.insetsController?.setSystemBarsAppearance(
            if(dark) 0 else WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS,
            WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS)
        root.setBackgroundColor(Color.parseColor(if(dark)"#171b1e" else "#f4f6f5"))
        status=TextView(this)
        root.addView(status)
        address=EditText(this).apply{
            setSingleLine();hint="Поиск или адрес";textSize=16f
            inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            imeOptions=EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
            setSelectAllOnFocus(true)
            setOnEditorActionListener{_,_,_->navigate(text.toString());true}
        }
        home=row(true).apply{setPadding(dp(24),dp(40),dp(24),dp(30))}
        landing=ScrollView(this).apply{isFillViewport=true;addView(home)}
        address.setPadding(dp(16),0,dp(16),0)
        address.setOnFocusChangeListener { _,focused ->
            if(!focused && ::active.isInitialized)address.setText(active.url)
        }
        root.addView(landing,LinearLayout.LayoutParams(-1,0,1f))
        view=GeckoView(this)
        root.addView(view,LinearLayout.LayoutParams(-1,0,1f))
        address.background=android.graphics.drawable.GradientDrawable().apply{setColor(if(dark)0xff2b353f.toInt() else 0xffe6ebef.toInt());cornerRadius=dp(18).toFloat()}
        if(!tv)root.addView(address,LinearLayout.LayoutParams(-1,dp(48)).apply{setMargins(dp(10),dp(7),dp(10),0)})
        backButton=button("←"){active.session.goBack()}
        nextButton=button("→"){active.session.goForward()}
        count=button("1"){tabGrid()}
        count.contentDescription="Вкладки"
        val bar=row()
        bottomBar=bar
        backButton.contentDescription="Назад"
        nextButton.contentDescription="Вперёд"
        val more=button("⋮"){menu()}.apply{contentDescription="Меню";textSize=26f}
        if(tv){
            bar.setPadding(dp(20),dp(8),dp(20),dp(8))
            bar.addView(backButton,dp(60),dp(54))
            bar.addView(nextButton,dp(60),dp(54))
            bar.addView(address,LinearLayout.LayoutParams(0,dp(54),1f))
            address.textSize=20f
            address.setTextColor(Color.WHITE)
            address.setHintTextColor(Color.LTGRAY)
            address.setOnFocusChangeListener{_,focused->
                address.background=shape(if(focused)Color.WHITE else 0xff303030.toInt())
                address.setTextColor(if(focused)Color.BLACK else Color.WHITE)
                address.setHintTextColor(if(focused)Color.DKGRAY else Color.LTGRAY)
                if(!focused && ::active.isInitialized)address.setText(active.url)
            }
            bar.addView(count,dp(72),dp(54))
            bar.addView(more,dp(64),dp(54))
            root.addView(bar,0,LinearLayout.LayoutParams(-1,dp(72)))
        }else{
            listOf(backButton,nextButton,button("Поиск"){focusAddress()},count,more).forEach{bar.addView(it,LinearLayout.LayoutParams(0,dp(52),1f))}
            val gesture=GestureDetector(this,object:GestureDetector.SimpleOnGestureListener(){
                override fun onDown(e:MotionEvent)=true
                override fun onFling(start:MotionEvent?,end:MotionEvent,vx:Float,vy:Float):Boolean{
                    if(start==null)return false
                    val dx=end.x-start.x; val dy=end.y-start.y
                    if(kotlin.math.abs(dx)>dp(64)&&kotlin.math.abs(dx)>kotlin.math.abs(dy)*2){
                        val index=tabs.indexOf(active)+(if(dx>0)-1 else 1)
                        tabs.getOrNull(index)?.let{select(it)}
                        return true
                    }
                    if(dy>dp(40)&&active.url.isNotEmpty()){active.session.reload();return true}
                    return false
                }
            })
            count.setOnTouchListener{button,event->
                val consumed=gesture.onTouchEvent(event)&&event.action==MotionEvent.ACTION_UP
                if(consumed){button.cancelPendingInputEvents();button.isPressed=false}
                consumed
            }
        }
        val tablet=resources.configuration.screenWidthDp>=600
        val barLp=LinearLayout.LayoutParams(if(tablet)dp(560) else -1,dp(54)).apply{gravity=Gravity.CENTER_HORIZONTAL}
        if(!tv)root.addView(bar,barLp)
        setContentView(root)
        if(tv)window.insetsController?.hide(WindowInsets.Type.systemBars())
        root.requestFocus()
        val labels=list("groups")
        list("tabs").forEachIndexed{i,url->if(allowed(url)||url.isBlank())tabs.add(Tab(false,url).apply{group=labels.getOrNull(i).orEmpty()})}
        val link=intent.dataString
        if(link!=null&&allowed(link))open(link) else if(tabs.isEmpty())open() else select(tabs.getOrElse(prefs.getInt("current",0)){tabs.first()})
        onBackPressedDispatcher.addCallback(this,object:OnBackPressedCallback(true){
            override fun handleOnBackPressed(){
                when {
                    tv&&active.url.isNotEmpty()&&!bottomBar.hasFocus()->count.requestFocus()
                    active.back->active.session.goBack()
                    tabs.size>1||active.incognito->close()
                    else->moveTaskToBack(true)
                }
            }
        })
    }
    override fun dispatchKeyEvent(event:KeyEvent):Boolean{
        if(tv && event.action==KeyEvent.ACTION_DOWN && ::active.isInitialized){
            when(event.keyCode){
                KeyEvent.KEYCODE_MENU->{menu();return true}
                KeyEvent.KEYCODE_SEARCH->{focusAddress();return true}
                KeyEvent.KEYCODE_BOOKMARK->{library("marks");return true}
                KeyEvent.KEYCODE_TV_CONTENTS_MENU->{tabGrid();return true}
                KeyEvent.KEYCODE_DPAD_DOWN->if(bottomBar.hasFocus()&&active.url.isNotBlank()){view.requestFocus();return true}
                KeyEvent.KEYCODE_CHANNEL_UP,KeyEvent.KEYCODE_CHANNEL_DOWN->{
                    val delta=if(event.keyCode==KeyEvent.KEYCODE_CHANNEL_UP)1 else -1
                    select(tabs[(tabs.indexOf(active)+tabs.size+delta)%tabs.size]);return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }
    override fun onPause(){persist();if(active.session.isOpen)active.session.setActive(false);super.onPause()}
    override fun onResume(){super.onResume();if(active.session.isOpen)active.session.setActive(true)}
    override fun onDestroy(){if(configured)runtime?.webExtensionController?.setPromptDelegate(null);view.releaseSession();tabs.filter{it.session.isOpen}.forEach{it.session.close()};super.onDestroy()}
}
