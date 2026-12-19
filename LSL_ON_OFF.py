// ============================================================
//  WebTV OnOff Controller v4.1 (Name/UUID Allowlist + Sync)
// ============================================================

integer state_on = 0;
integer face;
integer link;

integer stand1;
integer stand2;
integer stand3; 
integer frame;


integer button_face = 0;
integer screen_face = 1;
integer frame_face  = 2;
integer logo_face   = 3;
integer back_face   = 4; 
integer web_face    = 5;
float m1=1.0;
float m2=0.0;
float m3=0.0;
vector screen_adjust=<1.03, 1.05, 0.00>;
string tv_texture = "21d7c8a9-28c5-f436-083d-2b7d0d594dec";


/*
integer button_face=0; 
integer screen_face=2;
integer frame_face=5;
integer logo_face=3;
integer back_face=4; 
integer web_face=1;
float m1=0.0;
float m2=1.0;
float m3=0.0;
vector screen_adjust=<1.00, 1.00, 0.00>;
string tv_texture = "704acfcc-dade-771a-c943-c295b464e2d9";
*/


integer lock = 1;
key user;

float g_off_screen_alpha = 0.9;

string logo_textu  = "7bcc390c-2918-9aa9-6857-baacd35b4a31";
string black_textu = "d29cd6a4-8d69-9625-ce40-50e8c9dfb177";

string screen_textu  = "35b01ba2-fbd1-c4d0-8453-cb2a27ff6e8a";
string startup_textu = "2b9019ad-7c9b-17c2-abe8-e0cfe06d3d8f";

string  gAllowlistNotecard = "Users-TV";
list    gAllowedUsers      = [];
key     gAllowlistQuery;
integer gAllowlistLine     = 0;
integer gAllowlistReady    = FALSE;

////////////////////////////////////////////////////////////////////////////////
float clamp01(float val)
{
    if (val < 0.0) return 0.0;
    if (val > 1.0) return 1.0;
    return val;
}

////////////////////////////////////////////////////////////////////////////////
apply_off_screen_alpha()
{
    if (frame > 0)
    {
        llSetLinkAlpha(frame, g_off_screen_alpha, screen_face);
    }
}

////////////////////////////////////////////////////////////////////////////////
load_allowlist()
{
    gAllowedUsers   = [];
    gAllowlistLine  = 0;
    gAllowlistReady = FALSE;

    if (llGetInventoryType(gAllowlistNotecard) == INVENTORY_NOTECARD)
    {
        gAllowlistQuery = llGetNotecardLine(gAllowlistNotecard, gAllowlistLine);
    }
    else
    {
        gAllowlistReady = TRUE; // Sem notecard; apenas o dono tem acesso quando bloqueado
    }
}

////////////////////////////////////////////////////////////////////////////////
integer is_authorized_user(key avatar)
{
    if (avatar == llGetOwner()) return TRUE;

    string k_str = llToLower((string)avatar);
    if (llListFindList(gAllowedUsers, [k_str]) != -1) return TRUE;

    string uname = llToLower(llGetUsername(avatar));
    if (uname != "" && llListFindList(gAllowedUsers, [uname]) != -1) return TRUE;

    string dname = llToLower(llKey2Name(avatar));
    if (dname != "" && llListFindList(gAllowedUsers, [dname]) != -1) return TRUE;

    return FALSE;
}

////////////////////////////////////////////////////////////////////////////////
toggle_power()
{
    if (state_on == FALSE)
    { 
        llSetTimerEvent(60); 

        llSetLinkPrimitiveParamsFast(frame, [
            PRIM_TEXTURE,    screen_face, startup_textu, screen_adjust, <0, 0, 0>, 0,
            PRIM_FULLBRIGHT, screen_face, TRUE,
            PRIM_COLOR,      screen_face, <1.0, 1.0, 1.0>, 1.0,
            PRIM_FULLBRIGHT, web_face,    TRUE
        ]);
      
        llSetLinkAlpha(frame, 1.0, screen_face);
        llSleep(4.0); 

        llSetLinkPrimitiveParamsFast(frame, [
            PRIM_TEXTURE,    screen_face, screen_textu, screen_adjust, <0, 0, 0>, 0,
            PRIM_FULLBRIGHT, screen_face, TRUE,
            PRIM_FULLBRIGHT, web_face,    TRUE
        ]);
                
        llSetLinkAlpha(frame, 0.0, web_face);
        state_on = TRUE;
        llMessageLinked(LINK_SET, 0, "TV_ON", user);
                
        llSetLinkPrimitiveParamsFast(frame, [
            PRIM_TEXTURE, screen_face, screen_textu, screen_adjust, <0, 0, 0>, 0
        ]);
    } 
    else
    {
        llSetTimerEvent(0);
        llClearLinkMedia(frame, web_face);
        llSetLinkAlpha(frame, 0.0, web_face);
        apply_off_screen_alpha();
        llSetLinkColor(frame, <1.000, 0.522, 0.106>, button_face);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_GLOW, 0, 0.1]);
       
        llSetLinkPrimitiveParamsFast(frame, [PRIM_TEXTURE, screen_face, black_textu, screen_adjust, <0, 0, 0>, 0.0]);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_FULLBRIGHT, ALL_SIDES, FALSE]);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_FULLBRIGHT, logo_face,   TRUE]);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_FULLBRIGHT, button_face, TRUE]);

        state_on = FALSE;
        llMessageLinked(LINK_SET, 0, "TV_OFF", user);
    }
}

////////////////////////////////////////////////////////////////////////////////
GetLinkNum()
{

        frame = 2; 
        stand1 = 1; 

}

////////////////////////////////////////////////////////////////////////////////
default
{
    state_entry()
    {
        load_allowlist();
        GetLinkNum();

        state_on = 1;
        
        llSetLinkPrimitiveParamsFast(frame, [PRIM_FULLBRIGHT, button_face, TRUE]);
        llSetLinkPrimitiveParamsFast(LINK_SET, [PRIM_COLOR, ALL_SIDES, <1.0, 1.0, 1.0>, 1.0, PRIM_FULLBRIGHT, ALL_SIDES, FALSE]);
        llSetLinkPrimitiveParamsFast(LINK_SET, [PRIM_POINT_LIGHT, FALSE, <0,0,0>, 0, 0, 0, PRIM_GLOW, ALL_SIDES, 0.0]);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_TEXTURE, logo_face, logo_textu, <1.0, 1.0, 0.0>, <0.0, 0.0, 0.0>, 0.0]);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_FULLBRIGHT, ALL_SIDES, FALSE, PRIM_FULLBRIGHT, logo_face, TRUE]);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_TEXTURE, frame_face, tv_texture, <2,2,1>, <0,0,0>, PI/2]);
        llSetLinkPrimitiveParamsFast(stand1, [PRIM_TEXTURE, ALL_SIDES, tv_texture, <2,2,1>, <0,0,0>, PI/2]);

        llSetLinkAlpha(stand1, m1, 0);
        llSetLinkAlpha(stand1, m2, 1);
        llSetLinkAlpha(stand1, m3, 2);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_COLOR, back_face,   <0.0, 0.0, 0.0>, 0.85]);
        llSetLinkPrimitiveParamsFast(frame, [PRIM_COLOR, screen_face, <1.0, 1.0, 1.0>, 1.0]);
        
        toggle_power();
    }

    touch_start(integer n)
    {
        user = llDetectedKey(0);
        face = llDetectedTouchFace(0);
        link = llDetectedLinkNumber(0);

        if (lock == 1 && !is_authorized_user(user))
        {
            if (!gAllowlistReady)
            {
                llRegionSayTo(user, 0, "⏳ Security list is still loading, please try again in a moment.");
                return;
            }
            llSay(0, "🔒 The TV has been Locked by the owner");
            return;
        }

        if (lock == 1 && user != llGetOwner())
        {
            llMessageLinked(LINK_SET, 0, "NOTECARD_UNLOCK", user);
        }

        if (link == frame && face == button_face && state_on == FALSE)
        {
            toggle_power();
            llMessageLinked(LINK_SET, 0, "ALLOW_UNLOCK", user);
        }
        else if (link == frame && face == button_face && state_on == TRUE)
        {
            toggle_power();
        }
        else if (state_on == TRUE)
        {
            llMessageLinked(LINK_SET, 0, "ALLOW_UNLOCK", user);
        }
    }
    
    link_message(integer sender, integer num, string msg, key id)
    {
        if (msg == "RESET") llResetScript();
        if (msg == "TURN_ON")  { state_on = 0; toggle_power(); }
        if (msg == "TURN_OFF") { state_on = 1; toggle_power(); }
        
        if (msg == "LOCK") { lock = 1; }
        if (msg == "OPEN") { lock = 0; }
        
        if (msg == "TOGGLE") { user = id; toggle_power(); }

        if (msg == "BACK_ALPHA")
        {
            g_off_screen_alpha = clamp01((float)((string)id));
            if (!state_on)
            {
                apply_off_screen_alpha();
            }
        }
    }

    timer()
    {
        llSensor("", NULL_KEY, AGENT, 30.0, TWO_PI); 
    }

no_sensor()
    {
        if (state_on)
        {
            user = NULL_KEY;
            toggle_power();
        }
    }
    
    on_rez(integer p)
    {
        GetLinkNum();
        load_allowlist();
    }

    changed(integer change)
    {
        if (change & CHANGED_INVENTORY)
        {
            load_allowlist();
        }
        if (change & CHANGED_LINK)
        {
            GetLinkNum();
        }
    }
    
    dataserver(key query_id, string data)
    {
        if (query_id == gAllowlistQuery)
        {
            if (data == EOF)
            {
                gAllowlistReady = TRUE;
                return;
            }

            string line = llStringTrim(data, STRING_TRIM);
            if (line != "" && llGetSubString(line, 0, 1) != "//" && llGetSubString(line, 0, 0) != "#")
            {
                gAllowedUsers += [llToLower(line)];
            }

            gAllowlistLine++;
            gAllowlistQuery = llGetNotecardLine(gAllowlistNotecard, gAllowlistLine);
        }
    }    
}