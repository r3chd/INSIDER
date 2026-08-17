const TEXT = Object.freeze({

    overlay: {
        insider: "You are the Insider. {{name}} is choosing a word",
        follower: "You are the Follower. {{insiderName}} is the Insider. {{name}} is choosing a word",
        commoner: "You are a commoner. {{name}} is choosing a word",
        master: "Select a word:"
    },

    abort: {
        critical_role_left: "{{name}} ({{role}}) left — round ended.",
        too_few_players: "Too few players — round ended."
    }

})

export default TEXT;