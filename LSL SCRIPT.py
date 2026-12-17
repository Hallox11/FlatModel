string BASE_URL = "https://flatmodel.onrender.com"; 
string SECRET   = "MyUltraSecret123";

string my_serial;
string my_url;
key url_request;
key reg_request;
key last_clicker;
string nearby_list; 
string current_trigger;

string current_light_status = "off";
string current_neon_status  = "off";
string current_glow_status  = "off";
integer SYNC_CHANNEL = -85471;
string current_custom_sl_texture = "";

integer silent_register = FALSE;

vector currentcolor = <1.0, 0.0, 0.0>;
key texture_backup;
key default_pic_backup = "b91e7fb1-30d5-3b12-37cc-4664eea0cec0";

list g_lUuids;            
integer g_iSlideIndex = 0;
key g_kQueryId;            
string g_sNotecardName = "Photos-TV";
integer g_iFace = 1;      
float g_fInterval = 10.0; 
integer g_fInterval_int = 10;
integer g_slideStartedNotified = FALSE;
integer g_iNotecardLine = 0;

string light_effect_mode = "static";

integer stand1; 
integer stand2; 
integer stand3; 
integer stand_face;
integer frame;

integer screen_face = 1;
integer frame_face  = 2;
integer logo_face   = 3;
integer back_face   = 4; 
integer web_face    = 5;

float intensity = 0.5;
float radius    = 10.0;
float falloff   = 1.0;
float glow      = 0.0;

vector current_size;
string current_model = "model1";
integer current_stand_face = 1;

key pending_nearby_request = NULL_KEY; 

float gAlertRange = 15.0;  
integer gAlertEnabled = TRUE; 
integer gTvLocked = TRUE;  

key last_detected_agent;



///////////
request_url_and_register(string trigger)
{
    if (my_url != "") { llReleaseURL(my_url); my_url = ""; }
    current_trigger = trigger;
    silent_register = TRUE;
    url_request = llRequestSecureURL();
}
/////
reset_state_on_rez()
{
    if (my_url != "")
    {
        llReleaseURL(my_url);
    }
    my_url = "";
    url_request = NULL_KEY;
    reg_request = NULL_KEY;
    pending_nearby_request = NULL_KEY;
    last_detected_agent = NULL_KEY;

    current_trigger = "";
    light_effect_mode = "static";
    g_lUuids = [];
    g_iSlideIndex = 0;
    g_iNotecardLine = 0;
    g_slideStartedNotified = FALSE;

    llSetTimerEvent(0.0);
    llClearLinkMedia(frame, web_face);
}

/////
string build_register_payload(string status_val, string trigger_val)
{
    vector pos          = llGetPos();
    string clean_pos    = (string)((integer)pos.x) + "," + (string)((integer)pos.y) + "," + (string)((integer)pos.z);
    string creator_name = llKey2Name(llGetCreator());
    if (creator_name == "") creator_name = "Unknown Creator";
    list parcel         = llGetParcelDetails(pos, [PARCEL_DETAILS_NAME, PARCEL_DETAILS_ID]);

    return "action=register" +
           "&secret="    + llEscapeURL(SECRET) +
           "&url="       + llEscapeURL(my_url) +
           "&owner="     + llEscapeURL(llKey2Name(llGetOwner())) +
           "&creator="   + llEscapeURL(creator_name) +
           "&clicker="   + llEscapeURL(llKey2Name(last_clicker)) +
           "&land_name=" + llEscapeURL(llList2String(parcel, 0)) +
           "&land_id="   + llEscapeURL(llList2String(parcel, 1)) +
           "&pos="       + llEscapeURL(clean_pos) +
           "&object_id=" + llEscapeURL((string)llGetKey()) +
           "&region="    + llEscapeURL(llGetRegionName()) +
           "&nearby="    + llEscapeURL(nearby_list) +
           "&serial="    + llEscapeURL(my_serial) +
           "&status="    + llEscapeURL(status_val) +
           "&trigger="   + llEscapeURL(trigger_val);
}

/////
refresh_point_light()
{
    llSetLinkPrimitiveParamsFast(LINK_SET, [
        PRIM_POINT_LIGHT, TRUE, currentcolor, intensity, radius, falloff
    ]);
}

/////
showSlSlide(string uuid)
{
    if (uuid == "") return;

    llSetLinkAlpha(frame, 0.01, web_face);

    llSetLinkPrimitiveParamsFast(frame, [
        PRIM_COLOR, screen_face, <1.0, 1.0, 1.0>, 1.0,
        PRIM_TEXTURE, screen_face, uuid, <1.03, 1.05, 0.0>, <0.0, 0.0, 0.0>, 0.0
    ]);

    if (!g_slideStartedNotified)
    {
        g_slideStartedNotified = TRUE;
        llOwnerSay("✅ Slideshow Started");
        llOwnerSay("✨ Let yourself be Surprised and Enjoy our current selection");
        llOwnerSay("🔄 CLICK THE IMAGE TO GET BACK TO THE TV MENU");
    }
}

/////
playNextSlideshowFrame()
{
    integer total = llGetListLength(g_lUuids);
    if (total == 0) return;
    
    string currentUuid = llList2String(g_lUuids, g_iSlideIndex);
    
    if (currentUuid != "" && llStringLength(currentUuid) == 36)
    {
        llSetLinkPrimitiveParamsFast(frame, [
            PRIM_TEXTURE, screen_face, currentUuid, <1.03, 1.05, 0.0>, <0.0, 0.0, 0.0>, 0.0, 
            PRIM_COLOR, screen_face, <1.0, 1.0, 1.0>, 1.0
        ]);
        llSetLinkTexture(frame, currentUuid, screen_face);
    }

    g_iSlideIndex = (g_iSlideIndex + 1) % total;
}

/////
send_register(key clicker_id, string status_val, string trigger_val)
{
    string dados = build_register_payload(status_val, trigger_val);

    llHTTPRequest(BASE_URL + "/register", [
        HTTP_METHOD,        "POST",
        HTTP_MIMETYPE,      "application/x-www-form-urlencoded",
        HTTP_CUSTOM_HEADER, "ngrok-skip-browser-warning", "true"
    ], dados);
}

/////
init(key user_id, string status)
{
    if (status == "TV_ON")
    {
        register_tv(user_id, "TV_ON");
    }
    else
    {
        current_trigger = "TV_OFF";
        send_register(user_id, "TV_OFF", "TV_OFF");
        llClearLinkMedia(frame, web_face);
    }
}

/////
register_tv(key user_id, string trigger)
{
    last_clicker    = user_id;
    string username = llGetUsername(last_clicker);
    current_trigger = trigger;
    llOwnerSay("************************");
    llOwnerSay("Welcome " + (string)username);
    llOwnerSay("✅ Connecting to Server...");
    
    if (my_url != "")
    {
        llReleaseURL(my_url);
        my_url = "";
    }
    
    url_request = llRequestSecureURL();
}

/////
generate_serial()
{
    string owner_name  = llKey2Name(llGetOwner());
    string obj_uuid    = (string)llGetKey();
    string unique_part = llToUpper(llGetSubString(obj_uuid, 24, 35));
    my_serial = "TV-" + owner_name + "-" + unique_part;
}

/////
set_light_default()
{
    current_glow_status = "off";
    llSetLinkPrimitiveParamsFast(frame, [PRIM_GLOW, ALL_SIDES, 0.0]);
    llSetLinkPrimitiveParamsFast(stand1, [PRIM_GLOW, stand_face, 0.0]);
    set_ambilight_off();
    
    current_neon_status = "off";
    vector color = <1.0, 1.0, 1.0>;
    llSetLinkPrimitiveParamsFast(frame, [
        PRIM_COLOR,      frame_face, color, 1.0,
        PRIM_GLOW,       frame_face, 0.0,
        PRIM_TEXTURE,    frame_face, texture_backup, <2, 2, 1>, <0, 0, 0>, PI / 2,
        PRIM_FULLBRIGHT, frame_face, 0
    ]);
}

/////
set_visual_defaults()
{
    current_model = "model1";
    toggle_stand("model1");
    
    string carbon_uuid = "21d7c8a9-28c5-f436-083d-2b7d0d594dec"; 
    set_texture(carbon_uuid, <1, 1, 1>);
    llSetLinkAlpha(frame, 1.0, web_face);
    llSetLinkAlpha(frame, 1.0, frame_face);

    vector black = <0.0, 0.0, 0.0>;
    llSetLinkPrimitiveParamsFast(frame, [
        PRIM_COLOR,  back_face,   black, 0.80,
        PRIM_COLOR,  logo_face,   black, 0.80,
        PRIM_COLOR,  screen_face, black, 0.0 
    ]);

    //llOwnerSay("🎨 Visuals Reset: Model 1, Carbon Fiber, Black Backing.");
}

/////
set_size_default()
{
    set_preset("house");
    set_ratio("16/9");
    update_current_reference();
}

/////
update_current_reference()
{
    list params = llGetLinkPrimitiveParams(frame, [PRIM_SIZE]);
    current_size = llList2Vector(params, 0);
    llMessageLinked(LINK_THIS, 101, "REFRESH", "");
}

/////
set_ambilight_color(vector color)
{
    if (light_effect_mode != "slideshow") llSetTimerEvent(0.0);
    light_effect_mode = "static";
    currentcolor = color;
    refresh_point_light();
    llRegionSay(SYNC_CHANNEL, "SYNC_ON"); 
    llRegionSay(SYNC_CHANNEL, "STROBE_OFF|" + (string)color);
}

/////
set_ambilight_off()
{
    if (light_effect_mode != "slideshow") llSetTimerEvent(0.0);
    llSetLinkPrimitiveParamsFast(LINK_SET, [PRIM_POINT_LIGHT, FALSE, <0, 0, 0>, 0, 0, 0]);
    llRegionSay(SYNC_CHANNEL, "STROBE_OFF|<0, 0, 0>");
    llRegionSay(SYNC_CHANNEL, "SYNC_OFF"); 
}

/////
apply_light_preset(string mode)
{
    vector color; float inten; float rad; float fall; float glowVal;
    string ambiMode; string neonMode;

    if (mode == "active")
    {
        color = <1.0, 0.0, 0.67>;
        inten = 0.9; rad = 16.0; fall = 0.4; glowVal = 0.4;
        ambiMode = "on"; neonMode = "fixed";
    }
    else if (mode == "normal")
    {
        color = <0.48, 0.00, 1.00>;
        inten = 0.8; rad = 10.0; fall = 1.0; glowVal = 0.3;
        ambiMode = "on"; neonMode = "off";
    }
    else if (mode == "cozy")
    {
        color = <1.0, 0.53, 0.0>;
        inten = 0.25; rad = 7.0; fall = 1.4; glowVal = 0.15;
        ambiMode = "on"; neonMode = "off";
    }
    else return;

    intensity = inten; radius = rad; falloff = fall; currentcolor = color;

    if (ambiMode == "off")
    {
        set_ambilight_off();
        current_light_status = "off";
    }
    else if (ambiMode == "on")
    {
        set_ambilight_color(color);
        current_light_status = "on";
    }

    if (neonMode == "off")
    {
        current_neon_status = "off";
        llSetLinkPrimitiveParamsFast(frame, [
            PRIM_COLOR,      frame_face, <1, 1, 1>, 1.0,
            PRIM_GLOW,       frame_face, 0.0,
            PRIM_TEXTURE,    frame_face, texture_backup, <2.0, 2.0, 0.0>, <0.0, 0.0, 0.0>, 0.0,
            PRIM_FULLBRIGHT, frame_face, 0
        ]);
        llRegionSay(SYNC_CHANNEL, "SYNC_OFF");
    }
    else if (neonMode == "fixed")
    {
        current_neon_status = "on";
        llSetLinkPrimitiveParamsFast(frame, [
            PRIM_COLOR,      frame_face, color, 1.0,
            PRIM_FULLBRIGHT, frame_face, TRUE,
            PRIM_TEXTURE,    frame_face, TEXTURE_BLANK, <2.0, 2.0, 0.0>, <0.0, 0.0, 0.0>, 0.0
        ]);
        llRegionSay(SYNC_CHANNEL, "SYNC_ON");
    }

    llSetLinkPrimitiveParamsFast(frame, [
        PRIM_GLOW, frame_face, glowVal,
        PRIM_GLOW, back_face,  glowVal * 0.15,
        PRIM_GLOW, web_face,   glowVal * 0.10
    ]);
    llSetLinkPrimitiveParamsFast(stand1, [PRIM_GLOW, stand_face, glowVal]);
}

/////
set_ratio(string ratio)
{
    list parts = llParseString2List(ratio, ["/"], []);
    if (llGetListLength(parts) != 2) return;

    float numerator   = (float)llList2String(parts, 0);
    float denominator = (float)llList2String(parts, 1);
    if (denominator <= 0.0) return;

    float multiplier = numerator / denominator;

    list params = llGetLinkPrimitiveParams(frame, [PRIM_SIZE]);
    vector current_size = llList2Vector(params, 0);

    float h     = current_size.y;
    float new_w = h * multiplier;

    llSetLinkPrimitiveParamsFast(frame, [PRIM_SIZE, <new_w, h, current_size.z>]);

    float leg_w = new_w * 0.631; 
    vector current_leg = llList2Vector(llGetLinkPrimitiveParams(stand1, [PRIM_SIZE]), 0);
    llSetLinkPrimitiveParamsFast(stand1, [PRIM_SIZE, <leg_w, current_leg.y, current_leg.z>]);

    llMessageLinked(LINK_THIS, 101, "REFRESH", "");

    update_current_reference();
}

/////
set_preset(string mode)
{
    if (mode == "house")
    {
        llSetLinkPrimitiveParamsFast(frame,  [PRIM_POS_LOCAL, <-0.001500, 0.520500, 0.051700>]);            
        llSetLinkPrimitiveParamsFast(frame,  [PRIM_SIZE,      <2.179485, 1.225960, 0.030996>]);
        llSetLinkPrimitiveParamsFast(stand1, [PRIM_SIZE,      <1.375255, 0.541179, 0.623658>]);
    }
    else if (mode == "outside")
    {
        llSetLinkPrimitiveParamsFast(frame,  [PRIM_POS_LOCAL, <-0.002600, 0.910900, 0.090500>]);            
        llSetLinkPrimitiveParamsFast(frame,  [PRIM_SIZE,      <3.814098, 2.145430, 0.054243>]);
        llSetLinkPrimitiveParamsFast(stand1, [PRIM_SIZE,      <2.406696, 0.947063, 1.091402>]);
    }
    else if (mode == "cinema")
    {
        llSetLinkPrimitiveParamsFast(frame,  [PRIM_POS_LOCAL, <-0.007900, 2.758600, 0.274000>]);            
        llSetLinkPrimitiveParamsFast(frame,  [PRIM_SIZE,      <11.551270, 6.497587, 0.164279>]);
        llSetLinkPrimitiveParamsFast(stand1, [PRIM_SIZE,      <6.188646, 2.435304, 2.806461>]);
    }
    update_current_reference();
}

/////
set_texture(string uuid, vector color)
{    
    integer stand_face;
    if (current_model == "model1") stand_face = 0;
    if (current_model == "model2") stand_face = 1;
    if (current_model == "model3") stand_face = 2;

    llSetLinkPrimitiveParamsFast(stand1, [
        PRIM_TEXTURE, ALL_SIDES,  uuid, <2, 2, 1>, <0, 0, 0>, PI / 2,
        PRIM_COLOR,   ALL_SIDES,  color, 0
    ]);
    llSetLinkPrimitiveParamsFast(stand1, [PRIM_COLOR, stand_face, color, 1]);                                       
    llSetLinkPrimitiveParamsFast(frame,  [
        PRIM_TEXTURE, frame_face, uuid, <2, 2, 1>, <0, 0, 0>, PI / 2,
        PRIM_COLOR,   frame_face, color, 1
    ]);
                                         
    texture_backup = uuid;
}

/////
toggle_stand(string stand)
{
    if (stand == "model1")
    {
        stand_face = 0;  
        llSetLinkAlpha(stand1, 1.0, 0);
        llSetLinkAlpha(stand1, 0.0, 1);
        llSetLinkAlpha(stand1, 0.0, 2);
    }
    if (stand == "model2")
    {
        stand_face = 1;
        llSetLinkAlpha(stand1, 0.0, 0);
        llSetLinkAlpha(stand1, 1.0, 1);
        llSetLinkAlpha(stand1, 0.0, 2);
    }     
    if (stand == "model3")
    {
        stand_face = 2;
        llSetLinkAlpha(stand1, 0.0, 0);
        llSetLinkAlpha(stand1, 0.0, 1);
        llSetLinkAlpha(stand1, 1.0, 2);
    }     
}

/////
GetLinkNum()
{
    integer primCount = llGetNumberOfPrims(); 
    integer i; 
              
    for (i = 1; i <= primCount; i++)   
    {   
        if (llGetLinkName(i) == "frame") frame = i; 
        if (llGetLinkName(i) == "TheFrame-TV v4.1 Flat") stand1 = i; 
        if (llGetLinkName(i) == "stand2") stand2 = i; 
        if (llGetLinkName(i) == "stand3") stand3 = i; 
    } 
}

/////
reset_all_scripts()
{
    string this_script = llGetScriptName();
    integer total_scripts = llGetInventoryNumber(INVENTORY_SCRIPT);
    integer i;
    string script_name = "";
   
    for (i = total_scripts - 1; i >= 0; --i)
    {
        script_name = llGetInventoryName(INVENTORY_SCRIPT, i);

        if (script_name != this_script)
        {
            llResetOtherScript(script_name);
        }
    }

    llResetScript();   
}

/////
default
{
state_entry()
{
    generate_serial();
    GetLinkNum();
    reset_state_on_rez();          // clears the media and the old state, like a rezz
    update_current_reference();

    llSensorRepeat("", NULL_KEY, AGENT, gAlertRange, TWO_PI, 10.0);

    gTvLocked = TRUE;
    llMessageLinked(LINK_SET, 0, "LOCK", NULL_KEY);

    request_url_and_register("RESET");   // new: get a URL and tell the server
}

    link_message(integer sn, integer num, string msg, key id)
    {
        if (msg == "NOTECARD_UNLOCK")
        {
            gTvLocked = FALSE;
            return;
        }
        
        if (msg == "TV_ON")  
        {
            if (gTvLocked && id != llGetOwner())
            {
                llRegionSayTo(id, PUBLIC_CHANNEL, "🚫️ [SECURITY SYSTEM]: Access is restricted to the Owner.");
                return;
            }

            init(id, "TV_ON");
        }
        else if (msg == "TV_OFF")  
        {
            if (gTvLocked && id != llGetOwner())
            {
                llRegionSayTo(id, PUBLIC_CHANNEL, "🚫️ [SECURITY SYSTEM]: Access is restricted to the Owner.");
                return;
            }

            if (light_effect_mode != "slideshow") llSetTimerEvent(0.0);
            llSetLinkPrimitiveParamsFast(LINK_SET, [PRIM_POINT_LIGHT, FALSE, <0, 0, 0>, 0, 0, 0]);

            init(id, "TV_OFF");
        }
        else if (msg == "RESET")  
        {
            if (gTvLocked && id != llGetOwner())
            {
                llRegionSayTo(id, PUBLIC_CHANNEL, "🚫️ [SECURITY SYSTEM]: Access is restricted to the Owner.");
                return;
            }

            llResetScript();
        }
    }

    sensor(integer num)
    {
        nearby_list = "";
        integer i;
        
        key detected_key = llDetectedKey(0);
        string detected_name = llDetectedName(0);
        key owner = llGetOwner();

        if (detected_key == owner)
        {
            if (last_detected_agent != NULL_KEY)
            {
                last_detected_agent = NULL_KEY;
            }
        }
        else if (detected_key != last_detected_agent)
        {
            last_detected_agent = detected_key;
            
            if (gAlertEnabled)
            {
                llInstantMessage(owner, "🔔🔔 [ALARME SYSTEM] " + detected_name + " is on your House!!!");
            }
        }
        
        for (i = 0; i < num; i++)
        {
            nearby_list += llDetectedName(i);
            if (i < num - 1) nearby_list += ", ";
        }

        if (pending_nearby_request != NULL_KEY)
        {
            llHTTPResponse(pending_nearby_request, 200, nearby_list);
            pending_nearby_request = NULL_KEY;
        }
    }

    no_sensor()
    {
        nearby_list = "None";
        last_detected_agent = NULL_KEY;

        if (pending_nearby_request != NULL_KEY)
        {
            llHTTPResponse(pending_nearby_request, 200, "None");
            pending_nearby_request = NULL_KEY;
        }
    }

    http_request(key id, string method, string body)
    {
if (id == url_request)
{
    if (method == URL_REQUEST_GRANTED)
    {
        my_url = body;
        if (silent_register)
        {
            silent_register = FALSE;
            key who = last_clicker;
            if (who == NULL_KEY) who = llGetOwner();
            string st = current_trigger;
            if (st == "rezz") st = "REZZ";
            send_register(who, st, current_trigger);
        }
        else
        {
            reg_request = llHTTPRequest(BASE_URL + "/register", [
                HTTP_METHOD,        "POST",
                HTTP_MIMETYPE,      "application/x-www-form-urlencoded",
                HTTP_CUSTOM_HEADER, "ngrok-skip-browser-warning", "true"
            ], build_register_payload(current_trigger, current_trigger));
        }
    }
    else if (method == URL_REQUEST_DENIED)
    {
        silent_register = FALSE;
        llOwnerSay("⚠️ No free URLs on this parcel, the TV cannot register.");
    }
    return;
}

        list   parse = llParseString2List(body, ["|"], []);
        string cmd   = llList2String(parse, 0);
        string val   = llList2String(parse, 1);

        // --- Verificação e comandos críticos ---
        if (cmd == "verify")
        {
            list   parts        = llParseString2List(val, [":"], []);
            string recv_secret  = llList2String(parts, 0);

            if (recv_secret == SECRET && llGetCreator() == (key)"28d63f0c-07bc-4926-9552-d8956ce9e5f9")
            {
                llHTTPResponse(id, 200, "VERIFIED");
                //llOwnerSay("✅ Check OK");
            }
            else
            {
                llHTTPResponse(id, 403, "DENIED");
                llOwnerSay("❌ Check Fail — access denied");
            }
            return;
        }
        else if (cmd == "get_nearby")
        {
            pending_nearby_request = id;
            llSensor("", NULL_KEY, AGENT, 20.0, TWO_PI);
            return;
        }
        else if (cmd == "kill")
        {
            llHTTPResponse(id, 200, "OK");
            llDie();
            return;
        }
        else if (cmd == "fullreset")
        {
            llHTTPResponse(id, 200, "OK");
            set_visual_defaults();
            set_light_default();
            reset_all_scripts();
            return;
        }
        else if (cmd == "default_settings")
        {
            set_size_default();
            set_visual_defaults();
            set_light_default();
            llHTTPResponse(id, 200, "OK");
            return;
        }

        // --- Slideshow e modo de ecrã ---
        if (cmd == "notecard")
        {
            g_fInterval       = (float)val;
            g_fInterval_int   = (integer)g_fInterval;
            g_lUuids          = [];
            g_iSlideIndex     = 0;
            g_iNotecardLine   = 0;
            light_effect_mode = "slideshow";

            if (llGetInventoryType(g_sNotecardName) == INVENTORY_NOTECARD)
            {
                g_kQueryId = llGetNotecardLine(g_sNotecardName, 0);
                llOwnerSay("⏳ Reading notecard in background...");
            }
            else
            {
                llOwnerSay("🚫 Error: Notecard '" + g_sNotecardName + "' not found, please drop it on the TV!");
            }
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "screen_mode")
        {
            if (val == "sl")
            {
                string target_uuid = current_custom_sl_texture;
                if (target_uuid == "") target_uuid = (string)default_pic_backup;

                llOwnerSay("Slideshow Started, with a Show time of, " + (string)g_fInterval_int + "s...");
                showSlSlide(target_uuid);
            }
            else if (val == "web")
            {
                if (light_effect_mode == "slideshow") llSetTimerEvent(0.0);
                light_effect_mode      = "static";
                g_slideStartedNotified = FALSE;
                g_lUuids               = [];
                g_iSlideIndex          = 0;
                llOwnerSay("🔄 Slideshow Stopped, returning to TV");

                llSetLinkPrimitiveParamsFast(frame, [
                    PRIM_TEXTURE, screen_face, TEXTURE_TRANSPARENT, <1.0, 1.0, 0.0>, <0.0, 0.0, 0.0>, 0.0
                ]);
                llSetLinkAlpha(frame, 1.0, web_face);
                llSetLinkMedia(frame, web_face, [
                    PRIM_MEDIA_PERMS_CONTROL, PRIM_MEDIA_PERM_NONE,
                    PRIM_MEDIA_AUTO_PLAY, TRUE
                ]);
            }
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "set_slide")
        {
            current_custom_sl_texture = val;
            showSlSlide(current_custom_sl_texture);
            llHTTPResponse(id, 200, "OK");
            return;
        }

        // --- Segurança ---
        else if (cmd == "alert")
        {
            if (last_clicker == llGetOwner())
            {
                if (val == "on")
                {
                    gAlertEnabled = TRUE;
                    llOwnerSay("🔒 [SECURITY SYSTEM]: Proximity notification alerts are ENABLED.");
                }
                else if (val == "off")
                {
                    gAlertEnabled = FALSE;
                    llOwnerSay("🔓 [SECURITY SYSTEM]: Proximity notification alerts are DISABLED.");
                }
            }
            else
            {
                llSay(0, "⚠ Only the owner can change this");
            }
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "lock")
        {
            if (last_clicker == llGetOwner())
            {
                if (val == "on")
                {
                    gTvLocked = TRUE;
                    llMessageLinked(LINK_SET, 0, "LOCK", NULL_KEY);
                    llOwnerSay("🔒 [SECURITY SYSTEM]: TV Access Lock is now ACTIVE. Power ON restricted to owner.");
                }
                else if (val == "off")
                {
                    gTvLocked = FALSE;
                    llMessageLinked(LINK_SET, 0, "OPEN", NULL_KEY);
                    llOwnerSay("🔓 [SECURITY SYSTEM]: TV Access Lock is now INACTIVE. Public control access restored.");
                }
            }
            else
            {
                llSay(0, "⚠ Only the owner can change this");
            }
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "sensor_range")
        {
            gAlertRange = (float)val;
            llSensorRepeat("", NULL_KEY, AGENT, gAlertRange, TWO_PI, 10.0);
            llOwnerSay("🔍 Sensor range updated to " + (string)gAlertRange + " meters.");
            llHTTPResponse(id, 200, "OK");
            return;
        }

        // --- Estrutura, modelo, tamanho e textura ---
        else if (cmd == "legs")
        {
            if (val == "hide")
            {
                llSetLinkAlpha(stand1, 0.0, ALL_SIDES);
            }
            else if (val == "show")
            {
                if (current_model == "model1") llSetLinkAlpha(stand1, 1.0, 0);
                if (current_model == "model2") llSetLinkAlpha(stand1, 1.0, 1);
                if (current_model == "model3") llSetLinkAlpha(stand1, 1.0, 2);
            }
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "frame")
        {
            if (val == "hide")      llSetLinkAlpha(frame, 0.0, frame_face);
            else if (val == "show") llSetLinkAlpha(frame, 1.0, frame_face);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "model")
        {
            toggle_stand(val);
            current_model = val;
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "ratio")
        {
            set_ratio(val);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "texture")
        {
            integer len = llStringLength(val);
            if (len > 28)      set_texture(val, <1.0, 1.0, 1.0>);
            else if (len < 28) set_texture("5748decc-f629-461c-9a36-a35a221fe21f", (vector)val);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "SCALE")
        {
            llMessageLinked(LINK_THIS, 100, val, "");
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "PRESET")
        {
            if      (val == "house")   set_preset("house");
            else if (val == "outside") set_preset("outside");
            else if (val == "cinema")  set_preset("cinema");
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "reset")
        {
            if      (val == "size")   set_size_default();
            else if (val == "visual") set_visual_defaults();
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "browser")
        {
            if (val == "show")
            {
                llSetLinkMedia(frame, web_face, [PRIM_MEDIA_PERMS_CONTROL, PRIM_MEDIA_PERM_ANYONE]);
                llOwnerSay("🔓 [SECURITY SYSTEM]: Default SL Browser navigation bar is now ACTIVE.");
            }
            else if (val == "hide")
            {
                llSetLinkMedia(frame, web_face, [PRIM_MEDIA_PERMS_CONTROL, PRIM_MEDIA_PERM_NONE]);
                llOwnerSay("🔒 [SECURITY SYSTEM]: Default SL Browser navigation bar is now INACTIVE.");
            }
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "back_color")
        {
            llSetLinkPrimitiveParamsFast(frame, [
                PRIM_COLOR, back_face, (vector)val,
                llList2Float(llGetLinkPrimitiveParams(frame, [PRIM_COLOR, back_face]), 1)
            ]);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "back_alpha")
        {
            llSetLinkAlpha(frame, 1.0 - (float)val, back_face);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "web_alpha")
        {
            llSetLinkAlpha(frame, 1.0 - (float)val, web_face);
            llHTTPResponse(id, 200, "OK");
            return;
        }

        // --- Iluminação ---
        else if (cmd == "LIGHT_ON")
        {
            current_light_status = "on";
            set_ambilight_color((vector)val);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "LIGHT_OFF")
        {
            current_light_status = "off";
            set_ambilight_off();
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "ambi_intensity")
        {
            intensity = (float)val;
            refresh_point_light();
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "ambi_fall")
        {
            falloff = (float)val * 2.0;
            refresh_point_light();
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "ambi_range")
        {
            radius = (float)val * 20.0;
            refresh_point_light();
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "LIGHT_PRESET")
        {
            apply_light_preset(val);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "NEON_ON")
        {
            current_neon_status = "on";
            currentcolor        = (vector)val;
            if (light_effect_mode != "slideshow")
            {
                light_effect_mode = "static";
                llSetTimerEvent(0.0);
            }

            llSetLinkPrimitiveParamsFast(frame, [
                PRIM_COLOR,      frame_face, currentcolor, 1.0,
                PRIM_FULLBRIGHT, frame_face, TRUE,
                PRIM_TEXTURE,    frame_face, TEXTURE_BLANK, <2.0, 2.0, 0.0>, <0.0, 0.0, 0.0>, 0.0
            ]);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "NEON_OFF")
        {
            current_neon_status = "off";
            llSetLinkPrimitiveParamsFast(frame, [
                PRIM_COLOR,      frame_face, <1.0, 1.0, 1.0>, 1.0,
                PRIM_GLOW,       frame_face, 0.0,
                PRIM_TEXTURE,    frame_face, texture_backup, <2, 2, 1>, <0, 0, 0>, PI / 2,
                PRIM_FULLBRIGHT, frame_face, 0
            ]);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "GLOW_ON")
        {
            current_glow_status = "on";
            glow = (float)val;
            llSetLinkPrimitiveParamsFast(frame, [
                PRIM_GLOW, frame_face, glow,
                PRIM_GLOW, back_face,  0.1,
                PRIM_GLOW, web_face,   0.08
            ]);
            llSetLinkPrimitiveParamsFast(stand1, [
                PRIM_GLOW, stand_face, glow
            ]);
            llHTTPResponse(id, 200, "OK");
            return;
        }
        else if (cmd == "LIGHT_RESET")
        {
            set_light_default();
            llHTTPResponse(id, 200, "OK");
            return;
        }

        llHTTPResponse(id, 200, "OK");
    }

    http_response(key request_id, integer status, list metadata, string body)
    {
        if (request_id == reg_request && status == 200)
        {
            integer start = llSubStringIndex(body, "\"token\":\"") + 9;
            integer end   = llSubStringIndex(llGetSubString(body, start, -1), "\"") + start;
            string token  = llGetSubString(body, start, end - 1);

            integer rstart = llSubStringIndex(body, "\"room\":\"") + 8;
            integer rend   = llSubStringIndex(llGetSubString(body, rstart, -1), "\"") + rstart;
            string room    = llGetSubString(body, rstart, rend - 1);

            string app_url;
            if (token != "" && room != "")
            {
                app_url = BASE_URL + "/?token=" + token + "&room=" + room;
                llOwnerSay("✅ TV is Starting...");
                llOwnerSay("🟡 If TV won't start in 20 seconds, something is wrong.");
                llOwnerSay("💡 Check Media settings on your Viewer, make sure Autoplay Media is enabled.");
                llOwnerSay("✉️ Still not working? Send us a notecard.");
            }
            else if (token != "")
            {
                app_url = BASE_URL + "/?token=" + token;
                llOwnerSay("⚠️ Room não recebida — usando token apenas");
            }
            else
            {
                app_url = BASE_URL;
                llOwnerSay("⚠️ Token não recebido");
            }
     
            llSetLinkMedia(frame, web_face, [
                PRIM_MEDIA_CURRENT_URL,  app_url,
                PRIM_MEDIA_HOME_URL,     app_url,
                PRIM_MEDIA_AUTO_PLAY,    TRUE,
                PRIM_MEDIA_WIDTH_PIXELS, 1280,
                PRIM_MEDIA_HEIGHT_PIXELS, 720,
                PRIM_MEDIA_PERMS_CONTROL, PRIM_MEDIA_PERM_NONE
            ]);
            llSleep(10);
            llSetLinkAlpha(frame, 0.0, screen_face);
            llSetLinkAlpha(frame, 1.0, web_face);
        } 
    }

    on_rez(integer param)
    {
        generate_serial();
        GetLinkNum();
        reset_state_on_rez();
        request_url_and_register("rezz");
        llSensorRepeat("", NULL_KEY, AGENT, gAlertRange, TWO_PI, 10.0);
        gTvLocked = TRUE;
        llMessageLinked(LINK_SET, 0, "LOCK", NULL_KEY);
    }

    timer()
    {
        if (light_effect_mode == "slideshow")
        {
            playNextSlideshowFrame();
        }
        else
        {
            llSetTimerEvent(0.0);
        }
    }

    dataserver(key query_id, string data)
    {
        if (query_id == g_kQueryId)
        {
            if (data == EOF)
            {
                integer total = llGetListLength(g_lUuids);

                if (total > 0)
                {
                    llSetLinkAlpha(frame, 1.0, screen_face);
                    llSetLinkAlpha(frame, 0.01, web_face);

                    if (!g_slideStartedNotified)
                    {
                        g_slideStartedNotified = TRUE;
                        llOwnerSay("✅ Notecard read done! Upload Photos: " + (string)total);
                        llOwnerSay("✨ Slideshow Started, with a Show time of " + (string)g_fInterval_int + "s...");
                        llOwnerSay("🔄 CLICK THE IMAGE TO GET BACK TO THE TV MENU");
                    }

                    g_iSlideIndex = 0;
                    llSetTimerEvent(g_fInterval);

                    string firstUuid = llList2String(g_lUuids, g_iSlideIndex);
                    llSetLinkTexture(frame, firstUuid, screen_face);
                    g_iSlideIndex = (g_iSlideIndex + 1) % total;
                }
                else 
                {
                    llOwnerSay("🚫 Warning: The notecard is empty or with a bad format.");
                }
                return;
            }

            string uuid = llStringTrim(data, STRING_TRIM);
            if (llStringLength(uuid) == 36) 
            {
                g_lUuids += [uuid];
            }

            g_iNotecardLine++;
            g_kQueryId = llGetNotecardLine(g_sNotecardName, g_iNotecardLine);
        }
    }
}