
const signupSection = document.querySelector("#signupSection");
const loginSection = document.querySelector("#loginSection");

const showLogin = document.querySelector("#showLogin");
const showSignup = document.querySelector("#showSignup");

const signupForm = document.querySelector("#signupForm");
const loginForm = document.querySelector("#loginForm");


showLogin.addEventListener("click", function(event)
{
    event.preventDefault();

    signupSection.classList.add("hidden");
    loginSection.classList.remove("hidden");
});


showSignup.addEventListener("click", function(event)
{
    event.preventDefault();

    loginSection.classList.add("hidden");
    signupSection.classList.remove("hidden");
});


signupForm.addEventListener("submit", function(event)
{
    event.preventDefault();

    signupUser();
});


loginForm.addEventListener("submit", function(event)
{
    event.preventDefault();

    loginUser();
});


async function signupUser()
{
    const username = document.querySelector("#signupUsername").value;
    const email = document.querySelector("#signupEmail").value;
    const password = document.querySelector("#signupPassword").value;

    const response = await fetch("/signup",
    {
        method: "POST",
        headers:
        {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(
        {
            username: username,
            email: email,
            password: password
        })
    });

    const result = await response.json();

    if (response.ok)
    {
        window.location.href = "/home.html";
    }
    else
    {
        alert(result.message);
    }
}


async function loginUser()
{
    const email = document.querySelector("#loginEmail").value;
    const password = document.querySelector("#loginPassword").value;

    const response = await fetch("/login",
    {
        method: "POST",
        headers:
        {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(
        {
            email: email,
            password: password
        })
    });

    const result = await response.json();

    if (response.ok)
    {
        window.location.href = "/home.html";
    }
    else
    {
        alert(result.message);
    }
}
