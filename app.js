const express = require('express');
const app = express();
const userModel = require('./models/user');
const postModel = require('./models/post');
const cookieParser = require('cookie-parser');
const path = require('path');
const multer = require('multer');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

app.set("view engine", "ejs");
app.use(express.json());
app.use(express.urlencoded({extended:true}));
app.use(cookieParser());

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, './public/images/uploads/')
  },
  filename: function (req, file, cb) {
    crypto.randomBytes(12, (err, raw) => {
        if (err) return cb(err)
    const fn = raw.toString("hex") + path.extname(file.originalname);
    cb(null, fn);
    })
  }
})

const upload = multer({ storage: storage })

app.get('/',(req,res)=>{
    res.render("index");
});

app.get('/test',(req,res)=>{
    res.render("test");
});

app.get('/login',(req,res)=>{
    res.render("login");
});

app.get('/profile', isloggedin, async(req,res)=>{
    let user =  await userModel.findOne({email: req.user.email});
    let posts = await postModel.find({user: user._id}).populate('user');
    res.render("profile", {user, posts});
});

app.post('/upload', upload.single('image'), (req, res) => {
    console.log(req.file);
});

app.post('/post', isloggedin, async(req,res)=>{
    try {
        let user = await userModel.findOne({email: req.user.email});
        if(!user) {
            return res.status(400).send("User not found");
        }
        let post = await postModel.create({
            content: req.body.content,
            user: user._id,
        })
        user.posts.push(post._id);
        await user.save();
        res.redirect('/profile');
    } catch(err) {
        console.log(err);
        res.status(500).send("Error creating post: " + err.message);
    }
});

app.get('/like/:postid', isloggedin, async(req,res)=>{
    try {
        let user = await userModel.findOne({email: req.user.email});
        let post = await postModel.findById(req.params.postid).populate('likes');
        
        if(!post) {
            return res.status(400).send("Post not found");
        }
        
        // Check if user has already liked the post
        let userLiked = post.likes.some(like => like._id.toString() === user._id.toString());
        
        if(userLiked) {
            // Unlike - remove user from likes array
            post.likes = post.likes.filter(like => like._id.toString() !== user._id.toString());
        } else {
            // Like - add user to likes array
            post.likes.push(user._id);
        }
        
        await post.save();
        res.redirect('/profile');
    } catch(err) {
        console.log(err);
        res.status(500).send("Error liking post: " + err.message);
    }
});

app.get('/edit/:postid', isloggedin, async(req,res)=>{
    try {
        let user = await userModel.findOne({email: req.user.email});
        let post = await postModel.findById(req.params.postid).populate('user');
        
        if(!post) {
            return res.status(400).send("Post not found");
        }
        
        // Check if the user is the creator of the post
        if(user._id.toString() !== post.user._id.toString()) {
            return res.status(403).send("You can only edit your own posts");
        }
        
        res.render("edit", {post});
    } catch(err) {
        console.log(err);
        res.status(500).send("Error loading edit page: " + err.message);
    }
});

app.post('/update/:postid', isloggedin, async(req,res)=>{
    try {
        let user = await userModel.findOne({email: req.user.email});
        let post = await postModel.findById(req.params.postid);
        
        if(!post) {
            return res.status(400).send("Post not found");
        }
        
        // Check if the user is the creator of the post
        if(user._id.toString() !== post.user.toString()) {
            return res.status(403).send("You can only edit your own posts");
        }
        
        // Update the post content
        post.content = req.body.content;
        await post.save();
        
        res.redirect('/profile');
    } catch(err) {
        console.log(err);
        res.status(500).send("Error updating post: " + err.message);
    }
});

app.get('/delete/:postid', isloggedin, async(req,res)=>{
    try {
        let user = await userModel.findOne({email: req.user.email});
        let post = await postModel.findById(req.params.postid);
        
        if(!post) {
            return res.status(400).send("Post not found");
        }
        
        // Check if the user is the creator of the post
        if(user._id.toString() !== post.user.toString()) {
            return res.status(403).send("You can only delete your own posts");
        }
        
        // Remove post ID from user's posts array
        user.posts = user.posts.filter(postId => postId.toString() !== post._id.toString());
        await user.save();
        
        // Delete the post
        await postModel.findByIdAndDelete(req.params.postid);
        
        res.redirect('/profile');
    } catch(err) {
        console.log(err);
        res.status(500).send("Error deleting post: " + err.message);
    }
});

app.post('/register', async (req,res)=>{
    try {
        let {username, name, age, email, password} = req.body;
        let user = await userModel.findOne({email});
        if(user){
            return res.status(400).send("User already exists");
        }

        bcrypt.genSalt(10, (err, salt) => {
            bcrypt.hash(password, salt, async (err, hash) => {
                if(err) return res.status(500).send("Error hashing password");
                
                let user = await userModel.create({
                    username,
                    name,
                    age,
                    email,
                    password: hash,
                });
                let token = jwt.sign({email:email, userid: user._id},"shhh");
                res.cookie("token",token);
                res.send("User registered successfully");
            });
        });
    } catch (err) {
        res.status(500).send("Error: " + err.message);
    }
});

app.post('/login', async (req,res)=>{
    try {
        let {email, password} = req.body;
        let user = await userModel.findOne({email});
        if(!user){
            return res.status(400).send("something went wrong");
        }
        bcrypt.compare(password,user.password,(err,result)=>{
            if(result){
                let token = jwt.sign({email:email, userid: user._id},"shhh");
                res.cookie("token",token);
                res.status(200).redirect('/profile');
            } else {
                res.status(400).send("Wrong password");
            }
        })
    } catch (err) {
        res.status(500).send("Error: " + err.message);
    }
});

app.get('/logout',(req,res)=>{
    res.cookie("token", "");
    res.redirect('/login');
});

function isloggedin(req,res,next){
    if(req.cookies.token === undefined || req.cookies.token === ""){
        res.redirect("/login");
    } else {    
        try {
            let data = jwt.verify(req.cookies.token, "shhh");
            req.user=data;
            next();
        } catch(err) {
            res.send("Invalid token");
        }
    }
}

app.listen(3000,()=>{
    console.log("you are on port 3000");
});